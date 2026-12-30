import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CreateStickerPackDto, GifSearchQueryDto, ToggleFavoriteStickerDto } from './dto/sticker.dto';

export interface GifSearchResult {
  id: string;
  provider: string;
  previewUrl: string;
  mediaUrl: string;
  width: number;
  height: number;
  licenseNote: string;
}

@Injectable()
export class StickersService {
  constructor(private readonly prisma: PrismaService) {}

  async listPacks() {
    return this.prisma.stickerPacks.findMany({
      orderBy: [{ isOfficial: 'desc' }, { createdAt: 'desc' }],
      include: {
        stickers: {
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
  }

  async createPack(dto: CreateStickerPackDto) {
    return this.prisma.stickerPacks.create({
      data: {
        slug: dto.slug.trim(),
        title: dto.title.trim(),
        author: dto.author.trim(),
        licenseNote: dto.licenseNote.trim(),
        isAnimated: dto.isAnimated ?? false,
      },
    });
  }

  async toggleFavorite(userId: string, dto: ToggleFavoriteStickerDto) {
    const sticker = await this.prisma.stickers.findUnique({
      where: { id: dto.stickerId },
    });
    if (!sticker) {
      throw new NotFoundException('Sticker not found');
    }

    const existing = await this.prisma.userFavoriteStickers.findUnique({
      where: { userId_stickerId: { userId, stickerId: dto.stickerId } },
    });

    if (existing) {
      await this.prisma.userFavoriteStickers.delete({ where: { id: existing.id } });
      return { stickerId: dto.stickerId, favorited: false };
    }

    await this.prisma.userFavoriteStickers.create({
      data: { userId, stickerId: dto.stickerId },
    });
    return { stickerId: dto.stickerId, favorited: true };
  }

  async searchGifs(dto: GifSearchQueryDto): Promise<{ items: GifSearchResult[]; nextCursor: string | null }> {
    // Proxy/provider abstraction: wire an approved GIF provider adapter via env config
    // and enforce safe-search + attribution metadata before returning results.
    void dto;
    return { items: [], nextCursor: null };
  }
}
