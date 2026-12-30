import { Inject, Logger, forwardRef } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { ReceiptStatus } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import { AuthContext } from '../../common/types/auth-context';
import { ConversationsService } from '../../modules/conversations/conversations.service';
import { SendMessageDto } from '../../modules/messages/dto/message.dto';
import { MessagesService } from '../../modules/messages/messages.service';
import { WsAuthService } from './ws-auth.service';

@WebSocketGateway({
  namespace: '/ws',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class NexusGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(NexusGateway.name);

  constructor(
    private readonly wsAuth: WsAuthService,
    private readonly conversationsService: ConversationsService,
    @Inject(forwardRef(() => MessagesService))
    private readonly messagesService: MessagesService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const auth = await this.wsAuth.authenticateSocket(client);
      client.data.auth = auth;

      await client.join(this.userRoom(auth.userId));
      await client.join(this.deviceRoom(auth.deviceId));

      client.emit('connection:ready', {
        userId: auth.userId,
        deviceId: auth.deviceId,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unauthorized';
      client.emit('connection:error', { message });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    const auth = client.data.auth as AuthContext | undefined;
    if (auth) {
      this.logger.debug(`Disconnected user=${auth.userId} device=${auth.deviceId}`);
    }
  }

  @SubscribeMessage('conversation:join')
  async handleJoinConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string },
  ) {
    const auth = this.requireAuth(client);
    if (!body?.conversationId) {
      return { ok: false, error: 'conversationId is required' };
    }
    try {
      await this.conversationsService.assertMembership(
        body.conversationId,
        auth.userId,
      );
      await client.join(this.conversationRoom(body.conversationId));
      return { ok: true, conversationId: body.conversationId };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Forbidden',
      };
    }
  }

  @SubscribeMessage('conversation:leave')
  async handleLeaveConversation(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string },
  ) {
    if (body?.conversationId) {
      await client.leave(this.conversationRoom(body.conversationId));
    }
    return { ok: true };
  }

  @SubscribeMessage('message:send')
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: SendMessageDto & { conversationId?: string },
  ) {
    const auth = this.requireAuth(client);
    if (!body?.conversationId) {
      return { ok: false, error: 'conversationId is required' };
    }
    try {
      const message = await this.messagesService.sendMessage(
        auth,
        body.conversationId,
        body,
      );
      return { ok: true, data: message };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to send message',
      };
    }
  }

  @SubscribeMessage('message:ack')
  async handleMessageAck(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { messageId?: string; status?: ReceiptStatus },
  ) {
    const auth = this.requireAuth(client);
    if (!body?.messageId || !body?.status) {
      return { ok: false, error: 'messageId and status are required' };
    }
    try {
      const receipt = await this.messagesService.recordReceipt(auth, body.messageId, {
        status: body.status,
      });
      return { ok: true, data: receipt };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to record receipt',
      };
    }
  }

  @SubscribeMessage('typing:start')
  async handleTypingStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string },
  ) {
    return this.broadcastTyping(client, body?.conversationId, true);
  }

  @SubscribeMessage('typing:stop')
  async handleTypingStop(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string },
  ) {
    return this.broadcastTyping(client, body?.conversationId, false);
  }

  emitToConversation(conversationId: string, event: string, payload: unknown): void {
    this.server?.to(this.conversationRoom(conversationId)).emit(event, payload);
  }

  emitToUser(userId: string, event: string, payload: unknown): void {
    this.server?.to(this.userRoom(userId)).emit(event, payload);
  }

  private async broadcastTyping(
    client: Socket,
    conversationId: string | undefined,
    isTyping: boolean,
  ) {
    const auth = this.requireAuth(client);
    if (!conversationId) {
      return { ok: false, error: 'conversationId is required' };
    }
    try {
      await this.conversationsService.assertMembership(conversationId, auth.userId);
      client.to(this.conversationRoom(conversationId)).emit('typing:update', {
        conversationId,
        userId: auth.userId,
        deviceId: auth.deviceId,
        isTyping,
      });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Forbidden',
      };
    }
  }

  private requireAuth(client: Socket): AuthContext {
    const auth = client.data.auth as AuthContext | undefined;
    if (!auth) {
      throw new Error('Unauthenticated socket');
    }
    return auth;
  }

  private userRoom(userId: string): string {
    return `user:${userId}`;
  }

  private deviceRoom(deviceId: string): string {
    return `device:${deviceId}`;
  }

  private conversationRoom(conversationId: string): string {
    return `conversation:${conversationId}`;
  }

  @SubscribeMessage('call:signal')
  handleCallSignal(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: {
      callId: string;
      targetUserId: string;
      signalType: 'offer' | 'answer' | 'ice-candidate';
      payload: Record<string, unknown>;
    },
  ) {
    const userId = client.data?.userId as string | undefined;
    if (!userId || !body?.callId || !body?.targetUserId) {
      return { ok: false, error: 'INVALID_SIGNAL' };
    }
    this.server.to(`user:${body.targetUserId}`).emit('call:signal', {
      callId: body.callId,
      fromUserId: userId,
      signalType: body.signalType,
      payload: body.payload,
      sentAt: new Date().toISOString(),
    });
    return { ok: true };
  }
}
