import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthContext } from '../../common/types/auth-context';
import { UpdateProfileDto } from './dto/user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyProfile(auth: AuthContext) {
    const user = await this.prisma.user.findUnique({
      where: { id: auth.userId },
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        phone: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        profile: true,
      },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async updateMyProfile(auth: AuthContext, dto: UpdateProfileDto) {
    return this.prisma.$transaction(async (tx) => {
      if (dto.displayName !== undefined) {
        await tx.user.update({
          where: { id: auth.userId },
          data: { displayName: dto.displayName.trim() },
        });
      }

      const profile = await tx.profile.upsert({
        where: { userId: auth.userId },
        create: {
          userId: auth.userId,
          bio: dto.bio?.trim() ?? null,
          statusText: dto.statusText?.trim() ?? null,
          lastSeenVisibility: dto.lastSeenVisibility,
          readReceiptsEnabled: dto.readReceiptsEnabled,
        },
        update: {
          ...(dto.bio !== undefined ? { bio: dto.bio.trim() } : {}),
          ...(dto.statusText !== undefined
            ? { statusText: dto.statusText.trim() }
            : {}),
          ...(dto.lastSeenVisibility !== undefined
            ? { lastSeenVisibility: dto.lastSeenVisibility }
            : {}),
          ...(dto.readReceiptsEnabled !== undefined
            ? { readReceiptsEnabled: dto.readReceiptsEnabled }
            : {}),
        },
      });

      const user = await tx.user.findUnique({
        where: { id: auth.userId },
        select: {
          id: true,
          username: true,
          displayName: true,
        },
      });

      return { ...user, profile };
    });
  }

  async searchByUsername(auth: AuthContext, query: string) {
    const normalized = query.trim().toLowerCase();
    if (normalized.length < 2) {
      return [];
    }

    const blockedRelations = await this.prisma.blockedUser.findMany({
      where: {
        OR: [{ blockerId: auth.userId }, { blockedId: auth.userId }],
      },
      select: { blockerId: true, blockedId: true },
    });

    const excludedIds = new Set<string>([auth.userId]);
    for (const row of blockedRelations) {
      excludedIds.add(row.blockerId);
      excludedIds.add(row.blockedId);
    }

    return this.prisma.user.findMany({
      where: {
        isActive: true,
        id: { notIn: Array.from(excludedIds) },
        username: { startsWith: normalized },
      },
      take: 20,
      select: {
        id: true,
        username: true,
        displayName: true,
        profile: {
          select: {
            avatarUrl: true,
            statusText: true,
          },
        },
      },
    });
  }
}
