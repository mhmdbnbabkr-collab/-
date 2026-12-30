import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConversationRole, ConversationType } from '@prisma/client';
import { AuthContext } from '../../common/types/auth-context';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import {
  AddConversationMembersDto,
  CreateDirectConversationDto,
  CreateGroupConversationDto,
} from './dto/conversation.dto';

@Injectable()
export class ConversationsService {
  constructor(private readonly prisma: PrismaService) {}

  async assertMembership(conversationId: string, userId: string) {
    const member = await this.prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: { conversationId, userId },
      },
      include: {
        conversation: {
          select: { id: true, type: true, title: true },
        },
      },
    });
    if (!member) {
      throw new ForbiddenException('You are not a member of this conversation');
    }
    return member;
  }

  async createDirect(auth: AuthContext, dto: CreateDirectConversationDto) {
    if (dto.peerUserId === auth.userId) {
      throw new BadRequestException('Cannot create a direct conversation with yourself');
    }

    const peer = await this.prisma.user.findUnique({
      where: { id: dto.peerUserId },
      select: { id: true, isActive: true },
    });
    if (!peer || !peer.isActive) {
      throw new NotFoundException('Target user not found');
    }

    const blocked = await this.prisma.blockedUser.findFirst({
      where: {
        OR: [
          { blockerId: auth.userId, blockedId: dto.peerUserId },
          { blockerId: dto.peerUserId, blockedId: auth.userId },
        ],
      },
      select: { blockerId: true },
    });
    if (blocked) {
      throw new ForbiddenException('Cannot start conversation with a blocked user');
    }

    // Reuse an existing DIRECT conversation between the exact same two users.
    const existing = await this.prisma.conversation.findFirst({
      where: {
        type: ConversationType.DIRECT,
        AND: [
          { members: { some: { userId: auth.userId } } },
          { members: { some: { userId: dto.peerUserId } } },
        ],
      },
      include: {
        members: {
          select: {
            userId: true,
            role: true,
            lastReadSequence: true,
            user: {
              select: { id: true, username: true, displayName: true },
            },
          },
        },
      },
    });
    if (existing) {
      return existing;
    }

    return this.prisma.conversation.create({
      data: {
        type: ConversationType.DIRECT,
        createdById: auth.userId,
        members: {
          create: [
            { userId: auth.userId, role: ConversationRole.MEMBER },
            { userId: dto.peerUserId, role: ConversationRole.MEMBER },
          ],
        },
      },
      include: {
        members: {
          select: {
            userId: true,
            role: true,
            lastReadSequence: true,
            user: {
              select: { id: true, username: true, displayName: true },
            },
          },
        },
      },
    });
  }

  async createGroup(auth: AuthContext, dto: CreateGroupConversationDto) {
    const uniquePeerIds = Array.from(
      new Set(dto.memberIds.filter((id) => id !== auth.userId)),
    );
    if (uniquePeerIds.length === 0) {
      throw new BadRequestException('Group must include at least one other member');
    }

    const activeUsers = await this.prisma.user.findMany({
      where: { id: { in: uniquePeerIds }, isActive: true },
      select: { id: true },
    });
    if (activeUsers.length !== uniquePeerIds.length) {
      throw new BadRequestException('One or more member IDs are invalid or inactive');
    }

    return this.prisma.conversation.create({
      data: {
        type: ConversationType.GROUP,
        title: dto.title.trim(),
        createdById: auth.userId,
        members: {
          create: [
            { userId: auth.userId, role: ConversationRole.OWNER },
            ...uniquePeerIds.map((userId) => ({
              userId,
              role: ConversationRole.MEMBER,
            })),
          ],
        },
      },
      include: {
        members: {
          select: {
            userId: true,
            role: true,
            lastReadSequence: true,
            user: {
              select: { id: true, username: true, displayName: true },
            },
          },
        },
      },
    });
  }

  async listMyConversations(auth: AuthContext, limit = 30) {
    const rows = await this.prisma.conversation.findMany({
      where: {
        members: { some: { userId: auth.userId } },
      },
      orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
      take: limit,
      include: {
        members: {
          select: {
            userId: true,
            role: true,
            lastReadSequence: true,
            mutedUntil: true,
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                profile: { select: { avatarUrl: true, statusText: true } },
              },
            },
          },
        },
        messages: {
          orderBy: { sequenceNumber: 'desc' },
          take: 1,
          select: {
            id: true,
            clientMessageId: true,
            senderId: true,
            senderDeviceId: true,
            sequenceNumber: true,
            kind: true,
            ciphertext: true,
            state: true,
            deletedAt: true,
            createdAt: true,
          },
        },
      },
    });

    return rows.map((c) => {
      const me = c.members.find((m) => m.userId === auth.userId);
      const lastMsg = c.messages[0] ?? null;
      const lastReadSeq = me?.lastReadSequence ?? 0;
      const unreadCount = lastMsg
        ? Math.max(0, lastMsg.sequenceNumber - lastReadSeq)
        : 0;

      return {
        id: c.id,
        type: c.type,
        title: c.title,
        lastMessageAt: c.lastMessageAt,
        createdAt: c.createdAt,
        unreadCount,
        members: c.members,
        lastMessage: lastMsg
          ? {
              id: lastMsg.id,
              clientMessageId: lastMsg.clientMessageId,
              senderId: lastMsg.senderId,
              senderDeviceId: lastMsg.senderDeviceId,
              sequenceNumber: lastMsg.sequenceNumber,
              kind: lastMsg.kind,
              ciphertextBase64: lastMsg.deletedAt
                ? ''
                : Buffer.from(lastMsg.ciphertext).toString('base64'),
              state: lastMsg.state,
              isDeleted: Boolean(lastMsg.deletedAt),
              createdAt: lastMsg.createdAt,
            }
          : null,
      };
    });
  }

  async getById(auth: AuthContext, conversationId: string) {
    await this.assertMembership(conversationId, auth.userId);

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        members: {
          select: {
            userId: true,
            role: true,
            lastReadSequence: true,
            mutedUntil: true,
            joinedAt: true,
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                profile: { select: { avatarUrl: true, statusText: true } },
              },
            },
          },
        },
      },
    });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    return conversation;
  }

  async addMembers(
    auth: AuthContext,
    conversationId: string,
    dto: AddConversationMembersDto,
  ) {
    const actor = await this.assertMembership(conversationId, auth.userId);
    if (actor.conversation.type !== ConversationType.GROUP) {
      throw new BadRequestException('Cannot add members to a direct conversation');
    }
    if (
      actor.role !== ConversationRole.OWNER &&
      actor.role !== ConversationRole.ADMIN
    ) {
      throw new ForbiddenException('Only group owners or admins can add members');
    }

    const activeUsers = await this.prisma.user.findMany({
      where: { id: { in: dto.memberIds }, isActive: true },
      select: { id: true },
    });
    if (activeUsers.length === 0) {
      throw new BadRequestException('No valid active users provided');
    }

    await this.prisma.conversationMember.createMany({
      data: activeUsers.map((u) => ({
        conversationId,
        userId: u.id,
        role: ConversationRole.MEMBER,
      })),
      skipDuplicates: true,
    });

    return this.getById(auth, conversationId);
  }

  async removeMember(
    auth: AuthContext,
    conversationId: string,
    targetUserId: string,
  ) {
    const actor = await this.assertMembership(conversationId, auth.userId);
    if (actor.conversation.type !== ConversationType.GROUP) {
      throw new BadRequestException('Cannot remove members from a direct conversation');
    }

    const isSelf = targetUserId === auth.userId;
    if (
      !isSelf &&
      actor.role !== ConversationRole.OWNER &&
      actor.role !== ConversationRole.ADMIN
    ) {
      throw new ForbiddenException('Only group owners or admins can remove members');
    }

    const target = await this.prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: { conversationId, userId: targetUserId },
      },
      select: { role: true },
    });
    if (!target) {
      throw new NotFoundException('Member not found in this conversation');
    }
    if (!isSelf && target.role === ConversationRole.OWNER) {
      throw new ForbiddenException('Cannot remove the group owner');
    }

    await this.prisma.conversationMember.delete({
      where: {
        conversationId_userId: { conversationId, userId: targetUserId },
      },
    });

    return { conversationId, removedUserId: targetUserId, removed: true };
  }
}
