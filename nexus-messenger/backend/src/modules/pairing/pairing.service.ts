import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { ConfirmPairingSessionDto, CreatePairingSessionDto } from './dto/pairing.dto';

@Injectable()
export class PairingService {
  private static readonly TTL_MS = 3 * 60 * 1000;

  constructor(private readonly prisma: PrismaService) {}

  private hashNonce(nonce: string): string {
    return createHash('sha256').update(nonce).digest('hex');
  }

  async createSession(userId: string, dto: CreatePairingSessionDto) {
    const rawNonce = randomBytes(32).toString('base64url');
    const nonceHash = this.hashNonce(rawNonce);
    const expiresAt = new Date(Date.now() + PairingService.TTL_MS);

    const session = await this.prisma.pairingSessions.create({
      data: {
        initiatorUserId: userId,
        initiatorDeviceId: dto.deviceId,
        purpose: dto.purpose,
        nonceHash,
        metadata: (dto.metadata ?? {}) as object,
        status: 'PENDING',
        expiresAt,
      },
    });

    return {
      sessionId: session.id,
      purpose: session.purpose,
      nonce: rawNonce,
      expiresAt: session.expiresAt.toISOString(),
    };
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.pairingSessions.findUnique({ where: { id: sessionId } });
    if (!session || session.initiatorUserId !== userId) {
      throw new NotFoundException('Pairing session not found');
    }
    return this.prisma.pairingSessions.update({
      where: { id: sessionId },
      data: { status: 'REVOKED' },
    });
  }

  async confirmAndConsume(userId: string, dto: ConfirmPairingSessionDto) {
    const nonceHash = this.hashNonce(dto.nonce);
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const session = await tx.pairingSessions.findUnique({
        where: { id: dto.sessionId },
      });

      if (!session) {
        throw new NotFoundException('Pairing session not found');
      }
      if (session.nonceHash !== nonceHash) {
        throw new BadRequestException('Invalid pairing nonce');
      }
      if (session.expiresAt <= now) {
        await tx.pairingSessions.update({
          where: { id: session.id },
          data: { status: 'EXPIRED' },
        });
        throw new BadRequestException('Pairing session expired');
      }

      const claimed = await tx.pairingSessions.updateMany({
        where: {
          id: session.id,
          status: 'PENDING',
          expiresAt: { gt: now },
        },
        data: {
          status: 'CONSUMED',
          targetUserId: userId,
          targetDeviceId: dto.targetDeviceId,
          confirmedAt: now,
          consumedAt: now,
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException('Pairing session already used or revoked');
      }

      return {
        sessionId: session.id,
        purpose: session.purpose,
        initiatorUserId: session.initiatorUserId,
        initiatorDeviceId: session.initiatorDeviceId,
        targetUserId: userId,
        targetDeviceId: dto.targetDeviceId,
        status: 'CONSUMED',
      };
    });
  }
}
