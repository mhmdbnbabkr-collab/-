import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CompleteUploadDto, InitUploadDto } from './dto/media.dto';

@Injectable()
export class MediaService {
  private static readonly MAX_FILE_BYTES = 250 * 1024 * 1024; // 250 MB

  constructor(private readonly prisma: PrismaService) {}

  async initUpload(uploaderId: string, dto: InitUploadDto) {
    if (dto.sizeBytes > MediaService.MAX_FILE_BYTES) {
      throw new BadRequestException('File exceeds maximum allowed size');
    }

    const attachmentId = randomUUID();
    const storageKey = `encrypted/${uploaderId}/${attachmentId}`;

    const record = await this.prisma.attachments.create({
      data: {
        id: attachmentId,
        messageId: dto.messageId ?? null,
        uploaderId,
        fileName: dto.fileName,
        mimeType: dto.mimeType,
        sizeBytes: BigInt(dto.sizeBytes),
        sha256Hex: dto.sha256Hex.toLowerCase(),
        totalChunks: dto.totalChunks,
        status: 'PENDING',
        storageKey,
      },
    });

    return {
      attachmentId: record.id,
      storageKey: record.storageKey,
      totalChunks: record.totalChunks,
      status: record.status,
    };
  }

  async completeUpload(uploaderId: string, dto: CompleteUploadDto) {
    const attachment = await this.prisma.attachments.findUnique({
      where: { id: dto.attachmentId },
    });

    if (!attachment || attachment.uploaderId !== uploaderId) {
      throw new NotFoundException('Attachment not found');
    }

    if (attachment.sha256Hex !== dto.assembledSha256Hex.toLowerCase()) {
      await this.prisma.attachments.update({
        where: { id: attachment.id },
        data: { status: 'FAILED' },
      });
      throw new BadRequestException('SHA-256 integrity check failed');
    }

    const updated = await this.prisma.attachments.update({
      where: { id: attachment.id },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
      },
    });

    return {
      attachmentId: updated.id,
      status: updated.status,
      completedAt: updated.completedAt?.toISOString(),
    };
  }
}
