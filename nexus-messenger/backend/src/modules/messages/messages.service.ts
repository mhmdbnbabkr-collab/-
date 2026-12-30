import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import {
  ConversationRole,
  MessageKind,
  MessageState,
  ReceiptStatus,
} from '@prisma/client';
import { AuthContext } from '../../common/types/auth-context';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { NexusGateway } from '../../infrastructure/websocket/nexus.gateway';
import { ConversationsService } from '../conversations/conversations.service';
import {
  ListMessagesQueryDto,
  MAX_ENVELOPE_CIPHERTEXT_BYTES,
  MessageReceiptDto,
  SendMessageDto,
} from './dto/message.dto';

export interface SerializedMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderDeviceId: string | null;
  clientMessageId: string;
  protocolVersion: number;
  sequenceNumber: number;
  kind: MessageKind;
  ciphertextBase64: string;
  replyToId: string | null;
  state: MessageState;
  isDeleted: boolean;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  deduplicated?: boolean;
}

const STATE_RANK: Record<MessageState, number> = {
  FAILED: 0,
  QUEUED: 1,
  ACCEPTED: 2,
  DELIVERED: 3,
  READ: 4,
};

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversationsService: ConversationsService,
    @Inject(forwardRef(() => NexusGateway))
    private readonly gateway: NexusGateway,
  ) {}

  async sendMessage(
    auth: AuthContext,
    conversationId: string,
    dto: SendMessageDto,
  ): Promise<SerializedMessage> {
    await this.conversationsService.assertMembership(conversationId, auth.userId);

    // 1. Idempotency / deduplication check across Internet & local transports.
    const existing = await this.prisma.message.findUnique({
      where: { clientMessageId: dto.clientMessageId },
    });
    if (existing) {
      if (
        existing.conversationId !== conversationId ||
        existing.senderId !== auth.userId
      ) {
        throw new ConflictException(
          'clientMessageId is already used by another message',
        );
      }
      return { ...this.serialize(existing), deduplicated: true };
    }

    // 2. Decode & enforce inline ciphertext size ceiling.
    const ciphertext = this.decodeCiphertext(dto.ciphertextBase64);

    // 3. Validate replyToId belongs to the same conversation.
    if (dto.replyToId) {
      const parent = await this.prisma.message.findUnique({
        where: { id: dto.replyToId },
        select: { id: true, conversationId: true },
      });
      if (!parent || parent.conversationId !== conversationId) {
        throw new BadRequestException(
          'replyToId does not reference a message in this conversation',
        );
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const last = await tx.message.findFirst({
        where: { conversationId },
        orderBy: { sequenceNumber: 'desc' },
        select: { sequenceNumber: true },
      });
      const nextSequence = (last?.sequenceNumber ?? 0) + 1;

      const msg = await tx.message.create({
        data: {
          conversationId,
          senderId: auth.userId,
          senderDeviceId: auth.deviceId,
          clientMessageId: dto.clientMessageId,
          protocolVersion: dto.protocolVersion ?? 1,
          sequenceNumber: nextSequence,
          kind: dto.kind ?? MessageKind.TEXT,
          ciphertext,
          replyToId: dto.replyToId ?? null,
          state: MessageState.ACCEPTED,
        },
      });

      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: msg.createdAt },
      });

      await tx.conversationMember.update({
        where: {
          conversationId_userId: { conversationId, userId: auth.userId },
        },
        data: { lastReadSequence: nextSequence },
      });

      return msg;
    });

    const payload = this.serialize(created);
    this.gateway.emitToConversation(conversationId, 'message:new', payload);
    return payload;
  }

  async listMessages(
    auth: AuthContext,
    conversationId: string,
    query: ListMessagesQueryDto,
  ) {
    await this.conversationsService.assertMembership(conversationId, auth.userId);
    const limit = query.limit ?? 50;

    if (query.afterSequence !== undefined) {
      const rows = await this.prisma.message.findMany({
        where: {
          conversationId,
          sequenceNumber: { gt: query.afterSequence },
        },
        orderBy: { sequenceNumber: 'asc' },
        take: limit,
      });

      const lastSeq =
        rows.length > 0 ? rows[rows.length - 1].sequenceNumber : query.afterSequence;
      return {
        items: rows.map((m) => this.serialize(m)),
        syncMode: 'afterSequence' as const,
        cursor: lastSeq,
        hasMore: rows.length === limit,
      };
    }

    const rows = await this.prisma.message.findMany({
      where: {
        conversationId,
        ...(query.beforeSequence !== undefined
          ? { sequenceNumber: { lt: query.beforeSequence } }
          : {}),
      },
      orderBy: { sequenceNumber: 'desc' },
      take: limit,
    });

    const oldestSeq =
      rows.length > 0 ? rows[rows.length - 1].sequenceNumber : null;
    return {
      items: rows.reverse().map((m) => this.serialize(m)),
      syncMode: 'history' as const,
      cursor: oldestSeq,
      hasMore: rows.length === limit,
    };
  }

  async recordReceipt(
    auth: AuthContext,
    messageId: string,
    dto: MessageReceiptDto,
  ) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        sequenceNumber: true,
        state: true,
      },
    });
    if (!message) {
      throw new NotFoundException('Message not found');
    }

    await this.conversationsService.assertMembership(
      message.conversationId,
      auth.userId,
    );

    if (message.senderId === auth.userId) {
      throw new BadRequestException('Cannot submit receipt for your own message');
    }

    const now = new Date();
    const targetState =
      dto.status === ReceiptStatus.READ
        ? MessageState.READ
        : MessageState.DELIVERED;

    const result = await this.prisma.$transaction(async (tx) => {
      const existingReceipt = await tx.messageReceipt.findUnique({
        where: {
          messageId_deviceId: {
            messageId: message.id,
            deviceId: auth.deviceId,
          },
        },
      });

      const nextStatus =
        existingReceipt?.status === ReceiptStatus.READ
          ? ReceiptStatus.READ
          : dto.status;

      const receipt = await tx.messageReceipt.upsert({
        where: {
          messageId_deviceId: {
            messageId: message.id,
            deviceId: auth.deviceId,
          },
        },
        create: {
          messageId: message.id,
          userId: auth.userId,
          deviceId: auth.deviceId,
          status: nextStatus,
          deliveredAt: now,
          readAt: nextStatus === ReceiptStatus.READ ? now : null,
        },
        update: {
          status: nextStatus,
          readAt:
            nextStatus === ReceiptStatus.READ
              ? existingReceipt?.readAt ?? now
              : existingReceipt?.readAt ?? null,
        },
      });

      // Promote message state monotonically (never downgrade READ -> DELIVERED).
      let newState = message.state;
      if (STATE_RANK[targetState] > STATE_RANK[message.state]) {
        newState = targetState;
        await tx.message.update({
          where: { id: message.id },
          data: { state: newState },
        });
      }

      if (nextStatus === ReceiptStatus.READ) {
        const membership = await tx.conversationMember.findUnique({
          where: {
            conversationId_userId: {
              conversationId: message.conversationId,
              userId: auth.userId,
            },
          },
          select: { lastReadSequence: true },
        });

        if (
          membership &&
          message.sequenceNumber > membership.lastReadSequence
        ) {
          await tx.conversationMember.update({
            where: {
              conversationId_userId: {
                conversationId: message.conversationId,
                userId: auth.userId,
              },
            },
            data: { lastReadSequence: message.sequenceNumber },
          });
        }
      }

      return { receipt, newState };
    });

    const eventPayload = {
      messageId: message.id,
      conversationId: message.conversationId,
      userId: auth.userId,
      deviceId: auth.deviceId,
      status: result.receipt.status,
      messageState: result.newState,
      readAt: result.receipt.readAt,
      deliveredAt: result.receipt.deliveredAt,
    };

    this.gateway.emitToUser(message.senderId, 'message:receipt', eventPayload);
    return eventPayload;
  }

  async deleteMessage(auth: AuthContext, messageId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: { id: true, conversationId: true, senderId: true, deletedAt: true },
    });
    if (!message) {
      throw new NotFoundException('Message not found');
    }

    const membership = await this.conversationsService.assertMembership(
      message.conversationId,
      auth.userId,
    );

    const isModerator =
      membership.role === ConversationRole.OWNER ||
      membership.role === ConversationRole.ADMIN;
    if (message.senderId !== auth.userId && !isModerator) {
      throw new ForbiddenException('You can only delete your own messages');
    }

    if (message.deletedAt) {
      return { id: message.id, conversationId: message.conversationId, deleted: true };
    }

    const updated = await this.prisma.message.update({
      where: { id: message.id },
      data: {
        deletedAt: new Date(),
        ciphertext: Buffer.alloc(0),
      },
      select: { id: true, conversationId: true, deletedAt: true },
    });

    this.gateway.emitToConversation(
      message.conversationId,
      'message:deleted',
      updated,
    );
    return { ...updated, deleted: true };
  }

  private decodeCiphertext(base64: string): Buffer {
    const trimmed = base64.trim();
    if (!trimmed) {
      throw new BadRequestException('Encrypted payload cannot be empty');
    }
    const buf = Buffer.from(trimmed, 'base64');
    if (buf.length === 0) {
      throw new BadRequestException('Encrypted payload decoded to 0 bytes');
    }
    if (buf.length > MAX_ENVELOPE_CIPHERTEXT_BYTES) {
      throw new BadRequestException(
        `Encrypted payload exceeds inline limit (${MAX_ENVELOPE_CIPHERTEXT_BYTES} bytes); upload media via storage`,
      );
    }
    return buf;
  }

  private serialize(m: {
    id: string;
    conversationId: string;
    senderId: string;
    senderDeviceId: string | null;
    clientMessageId: string;
    protocolVersion: number;
    sequenceNumber: number;
    kind: MessageKind;
    ciphertext: Uint8Array | Buffer;
    replyToId: string | null;
    state: MessageState;
    editedAt: Date | null;
    deletedAt: Date | null;
    createdAt: Date;
  }): SerializedMessage {
    return {
      id: m.id,
      conversationId: m.conversationId,
      senderId: m.senderId,
      senderDeviceId: m.senderDeviceId,
      clientMessageId: m.clientMessageId,
      protocolVersion: m.protocolVersion,
      sequenceNumber: m.sequenceNumber,
      kind: m.kind,
      ciphertextBase64: m.deletedAt
        ? ''
        : Buffer.from(m.ciphertext).toString('base64'),
      replyToId: m.replyToId,
      state: m.state,
      isDeleted: Boolean(m.deletedAt),
      editedAt: m.editedAt,
      deletedAt: m.deletedAt,
      createdAt: m.createdAt,
    };
  }
}
