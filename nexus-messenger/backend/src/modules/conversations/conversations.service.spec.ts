import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConversationRole, ConversationType } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { ConversationsService } from './conversations.service';

describe('ConversationsService', () => {
  const auth = {
    userId: 'user-a',
    deviceId: 'device-a',
    sessionId: 'session-a',
    username: 'ahmed',
  };

  it('rejects accessing a conversation when user is not a member', async () => {
    const prisma = {
      conversationMember: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const service = new ConversationsService(prisma);
    await expect(service.assertMembership('conv-1', auth.userId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects starting a direct conversation with yourself', async () => {
    const prisma = {} as PrismaService;
    const service = new ConversationsService(prisma);
    await expect(
      service.createDirect(auth, { peerUserId: auth.userId }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reuses existing direct conversation instead of duplicating', async () => {
    const existing = { id: 'conv-existing', type: ConversationType.DIRECT, members: [] };
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'user-b', isActive: true }) },
      blockedUser: { findFirst: jest.fn().mockResolvedValue(null) },
      conversation: {
        findFirst: jest.fn().mockResolvedValue(existing),
        create: jest.fn(),
      },
    } as unknown as PrismaService;

    const service = new ConversationsService(prisma);
    const res = await service.createDirect(auth, { peerUserId: 'user-b' });
    expect(res).toBe(existing);
    expect(prisma.conversation.create).not.toHaveBeenCalled();
  });

  it('blocks non-admin members from adding users to a group', async () => {
    const prisma = {
      conversationMember: {
        findUnique: jest.fn().mockResolvedValue({
          role: ConversationRole.MEMBER,
          conversation: { id: 'grp-1', type: ConversationType.GROUP, title: 'Team' },
        }),
      },
    } as unknown as PrismaService;

    const service = new ConversationsService(prisma);
    await expect(
      service.addMembers(auth, 'grp-1', { memberIds: ['user-c'] }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
