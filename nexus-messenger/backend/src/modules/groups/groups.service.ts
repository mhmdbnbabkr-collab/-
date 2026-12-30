import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CreateGroupDto, CreateGroupInviteDto, GroupRoleDto, UpdateMemberRoleDto } from './dto/group.dto';

@Injectable()
export class GroupsService {
  constructor(private readonly prisma: PrismaService) {}

  private async requireRole(groupId: string, userId: string, allowed: GroupRoleDto[]) {
    const member = await this.prisma.groupMembers.findUnique({
      where: { groupId_userId: { groupId, userId } },
    });
    if (!member) {
      throw new ForbiddenException('Not a member of this group');
    }
    if (!allowed.includes(member.role as GroupRoleDto)) {
      throw new ForbiddenException('Insufficient group permissions');
    }
    return member;
  }

  async createGroup(actorUserId: string, dto: CreateGroupDto) {
    const memberIds = Array.from(new Set([actorUserId, ...(dto.initialMemberIds ?? [])]));

    return this.prisma.$transaction(async (tx) => {
      const group = await tx.groups.create({
        data: {
          title: dto.title.trim(),
          description: dto.description?.trim() ?? null,
          ownerUserId: actorUserId,
          isPrivate: dto.isPrivate ?? true,
        },
      });

      await tx.groupMembers.createMany({
        data: memberIds.map((userId) => ({
          groupId: group.id,
          userId,
          role: userId === actorUserId ? GroupRoleDto.OWNER : GroupRoleDto.MEMBER,
        })),
        skipDuplicates: true,
      });

      return group;
    });
  }

  async updateMemberRole(groupId: string, actorUserId: string, dto: UpdateMemberRoleDto) {
    await this.requireRole(groupId, actorUserId, [GroupRoleDto.OWNER]);

    if (dto.targetUserId === actorUserId && dto.role !== GroupRoleDto.OWNER) {
      throw new BadRequestException('Owner cannot demote self without transferring ownership');
    }

    return this.prisma.groupMembers.update({
      where: { groupId_userId: { groupId, userId: dto.targetUserId } },
      data: { role: dto.role },
    });
  }

  async removeMember(groupId: string, actorUserId: string, targetUserId: string) {
    const actor = await this.requireRole(groupId, actorUserId, [GroupRoleDto.OWNER, GroupRoleDto.ADMIN]);
    const target = await this.prisma.groupMembers.findUnique({
      where: { groupId_userId: { groupId, userId: targetUserId } },
    });

    if (!target) {
      throw new NotFoundException('Member not found');
    }
    if (target.role === GroupRoleDto.OWNER) {
      throw new ForbiddenException('Group owner cannot be removed');
    }
    if (actor.role === GroupRoleDto.ADMIN && target.role === GroupRoleDto.ADMIN) {
      throw new ForbiddenException('Admins cannot remove other admins');
    }

    await this.prisma.groupMembers.delete({
      where: { groupId_userId: { groupId, userId: targetUserId } },
    });
    return { removed: true, userId: targetUserId };
  }

  async createInvite(groupId: string, actorUserId: string, dto: CreateGroupInviteDto) {
    await this.requireRole(groupId, actorUserId, [GroupRoleDto.OWNER, GroupRoleDto.ADMIN]);

    const rawToken = randomBytes(24).toString('base64url');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + dto.ttlMinutes * 60 * 1000);

    const invite = await this.prisma.groupInvitations.create({
      data: {
        groupId,
        tokenHash,
        createdBy: actorUserId,
        maxUses: dto.maxUses,
        expiresAt,
      },
    });

    return {
      invitationId: invite.id,
      inviteToken: rawToken,
      expiresAt: invite.expiresAt.toISOString(),
      maxUses: invite.maxUses,
    };
  }
}
