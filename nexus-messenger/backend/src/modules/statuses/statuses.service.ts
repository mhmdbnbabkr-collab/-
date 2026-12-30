import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CreateStatusDto, StatusAudienceDto, StatusMediaTypeDto } from './dto/status.dto';

@Injectable()
export class StatusesService {
  constructor(private readonly prisma: PrismaService) {}

  async createStatus(authorUserId: string, dto: CreateStatusDto) {
    if (dto.mediaType === StatusMediaTypeDto.TEXT && !dto.captionOrText?.trim()) {
      throw new BadRequestException('Text status requires non-empty text');
    }
    if (dto.mediaType !== StatusMediaTypeDto.TEXT && !dto.attachmentId) {
      throw new BadRequestException('Image/Video status requires an attachmentId');
    }

    const expiresAt = new Date(Date.now() + dto.ttlHours * 60 * 60 * 1000);
    const targetIds = Array.from(new Set(dto.audienceUserIds ?? [])).filter((id) => id !== authorUserId);

    return this.prisma.$transaction(async (tx) => {
      const status = await tx.statuses.create({
        data: {
          authorUserId,
          mediaType: dto.mediaType,
          captionOrText: dto.captionOrText?.trim() ?? null,
          attachmentId: dto.attachmentId ?? null,
          backgroundColor: dto.backgroundColor ?? null,
          audience: dto.audience,
          expiresAt,
        },
      });

      if (dto.audience !== StatusAudienceDto.CONTACTS && targetIds.length > 0) {
        await tx.statusAudienceRules.createMany({
          data: targetIds.map((targetUserId) => ({
            statusId: status.id,
            targetUserId,
          })),
          skipDuplicates: true,
        });
      }

      return status;
    });
  }

  async markViewed(statusId: string, viewerId: string) {
    const now = new Date();
    const status = await this.prisma.statuses.findUnique({ where: { id: statusId } });
    if (!status || status.deletedAt || status.expiresAt <= now) {
      throw new NotFoundException('Status not found or expired');
    }

    return this.prisma.statusViews.upsert({
      where: { statusId_viewerId: { statusId, viewerId } },
      update: { viewedAt: now },
      create: { statusId, viewerId, viewedAt: now },
    });
  }

  async react(statusId: string, actorId: string, emoji: string) {
    const cleaned = emoji.trim();
    if (!cleaned) {
      throw new BadRequestException('Emoji is required');
    }
    const now = new Date();
    const status = await this.prisma.statuses.findUnique({ where: { id: statusId } });
    if (!status || status.deletedAt || status.expiresAt <= now) {
      throw new NotFoundException('Status not found or expired');
    }

    return this.prisma.statusReactions.upsert({
      where: { statusId_actorId: { statusId, actorId } },
      update: { emoji: cleaned },
      create: { statusId, actorId, emoji: cleaned },
    });
  }

  async toggleMuteAuthor(userId: string, mutedUserId: string) {
    if (userId === mutedUserId) {
      throw new BadRequestException('Cannot mute self');
    }
    const existing = await this.prisma.mutedStatusAuthors.findUnique({
      where: { userId_mutedUserId: { userId, mutedUserId } },
    });
    if (existing) {
      await this.prisma.mutedStatusAuthors.delete({ where: { id: existing.id } });
      return { mutedUserId, muted: false };
    }
    await this.prisma.mutedStatusAuthors.create({
      data: { userId, mutedUserId },
    });
    return { mutedUserId, muted: true };
  }

  async deleteStatus(statusId: string, actorUserId: string) {
    const status = await this.prisma.statuses.findUnique({ where: { id: statusId } });
    if (!status || status.deletedAt) {
      throw new NotFoundException('Status not found');
    }
    if (status.authorUserId !== actorUserId) {
      throw new ForbiddenException('Only the author can delete this status');
    }
    return this.prisma.statuses.update({
      where: { id: statusId },
      data: { deletedAt: new Date() },
    });
  }
}
