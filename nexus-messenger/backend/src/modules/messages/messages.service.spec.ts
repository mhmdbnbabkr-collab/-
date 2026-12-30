import { ConflictException } from '@nestjs/common';
import { MessageKind, MessageState, ReceiptStatus } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { NexusGateway } from '../../infrastructure/websocket/nexus.gateway';
import { ConversationsService } from '../conversations/conversations.service';
import { MessagesService } from './messages.service';

describe('MessagesService', () => {
  const auth = {
    userId: 'user-a',
    deviceId: 'device-a',
    sessionId: 'session-a',
    username: 'ahmed',
  };

  const mockConversations = {
    assertMembership: jest.fn().mockResolvedValue({ role: 'MEMBER' }),
  } as unknown as ConversationsService;

  const mockGateway = {
    emitToConversation: jest.fn(),
    emitToUser: jest.fn(),
  } as unknown as NexusGateway;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deduplicates retries with the same clientMessageId in the same conversation', async () => {
    const existingRow = {
      id: 'msg-1',
      conversationId: 'conv-1',
      senderId: 'user-a',
      senderDeviceId: 'device-a',
      clientMessageId: '11111111-1111-4111-8111-111111111111',
      protocolVersion: 1,
      sequenceNumber: 7,
      kind: MessageKind.TEXT,
      ciphertext: Buffer.from('cipher-bytes'),
      replyToId: null,
      state: MessageState.ACCEPTED,
      editedAt: null,
      deletedAt: null,
      createdAt: new Date(),
    };

    const prisma = {
      message: { findUnique: jest.fn().mockResolvedValue(existingRow) },
    } as unknown as PrismaService;

    const service = new MessagesService(prisma, mockConversations, mockGateway);
    const result = await service.sendMessage(auth, 'conv-1', {
      clientMessageId: existingRow.clientMessageId,
      ciphertextBase64: Buffer.from('cipher-bytes').toString('base64'),
    });

    expect(result.deduplicated).toBe(true);
    expect(result.id).toBe('msg-1');
    expect(result.sequenceNumber).toBe(7);
    expect(mockGateway.emitToConversation).not.toHaveBeenCalled();
  });

  it('rejects reusing clientMessageId across different conversations', async () => {
    const prisma = {
      message: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'msg-1',
          conversationId: 'conv-other',
          senderId: 'user-a',
        }),
      },
    } as unknown as PrismaService;

    const service = new MessagesService(prisma, mockConversations, mockGateway);
    await expect(
      service.sendMessage(auth, 'conv-1', {
        clientMessageId: '11111111-1111-4111-8111-111111111111',
        ciphertextBase64: Buffer.from('cipher').toString('base64'),
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('never downgrades READ message state back to DELIVERED', async () => {
    const now = new Date();
    const tx = {
      messageReceipt: {
        findUnique: jest.fn().mockResolvedValue({
          status: ReceiptStatus.READ,
          readAt: now,
        }),
        upsert: jest.fn().mockResolvedValue({
          status: ReceiptStatus.READ,
          deliveredAt: now,
          readAt: now,
        }),
      },
      message: { update: jest.fn() },
      conversationMember: {
        findUnique: jest.fn().mockResolvedValue({ lastReadSequence: 5 }),
        update: jest.fn(),
      },
    };

    const prisma = {
      message: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'msg-1',
          conversationId: 'conv-1',
          senderId: 'user-other',
          sequenceNumber: 5,
          state: MessageState.READ,
        }),
      },
      $transaction: jest.fn((fn) => fn(tx)),
    } as unknown as PrismaService;

    const service = new MessagesService(prisma, mockConversations, mockGateway);
    const res = await service.recordReceipt(auth, 'msg-1', {
      status: ReceiptStatus.DELIVERED,
    });

    expect(res.messageState).toBe(MessageState.READ);
    expect(res.status).toBe(ReceiptStatus.READ);
    expect(tx.message.update).not.toHaveBeenCalled();
  });
});
