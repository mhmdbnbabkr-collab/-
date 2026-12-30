import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { InitiateCallDto, UpdateCallMediaStateDto } from './dto/call.dto';

export interface IceServerConfig {
  urls: string[];
  username?: string;
  credential?: string;
}

@Injectable()
export class CallsService {
  constructor(private readonly prisma: PrismaService) {}

  getIceServers(): IceServerConfig[] {
    const servers: IceServerConfig[] = [
      { urls: [process.env.STUN_URL || 'stun:stun.l.google.com:19302'] },
    ];
    if (process.env.TURN_URL && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
      servers.push({
        urls: [process.env.TURN_URL],
        username: process.env.TURN_USERNAME,
        credential: process.env.TURN_CREDENTIAL,
      });
    }
    return servers;
  }

  async initiateCall(initiatorUserId: string, initiatorDeviceId: string | null, dto: InitiateCallDto) {
    const uniqueCallees = Array.from(new Set(dto.calleeUserIds)).filter((id) => id !== initiatorUserId);

    return this.prisma.$transaction(async (tx) => {
      const call = await tx.calls.create({
        data: {
          conversationId: dto.conversationId ?? null,
          initiatorUserId,
          callType: dto.callType,
          status: 'RINGING',
        },
      });

      await tx.callParticipants.createMany({
        data: [
          {
            callId: call.id,
            userId: initiatorUserId,
            deviceId: initiatorDeviceId,
            role: 'CALLER',
            cameraOn: dto.callType === 'VIDEO' || dto.callType === 'GROUP_VIDEO',
          },
          ...uniqueCallees.map((userId) => ({
            callId: call.id,
            userId,
            role: 'CALLEE' as const,
            cameraOn: false,
          })),
        ],
      });

      return { call, iceServers: this.getIceServers() };
    });
  }

  async updateMediaState(callId: string, userId: string, dto: UpdateCallMediaStateDto) {
    const participant = await this.prisma.callParticipants.findUnique({
      where: { callId_userId: { callId, userId } },
    });
    if (!participant) {
      throw new ForbiddenException('Not a participant in this call');
    }
    return this.prisma.callParticipants.update({
      where: { callId_userId: { callId, userId } },
      data: { muted: dto.muted, cameraOn: dto.cameraOn },
    });
  }

  async endCall(callId: string, userId: string, reason: string = 'HANGUP') {
    const call = await this.prisma.calls.findUnique({ where: { id: callId } });
    if (!call) {
      throw new NotFoundException('Call not found');
    }
    const participant = await this.prisma.callParticipants.findUnique({
      where: { callId_userId: { callId, userId } },
    });
    if (!participant) {
      throw new ForbiddenException('Not a participant in this call');
    }

    const now = new Date();
    return this.prisma.calls.update({
      where: { id: callId },
      data: {
        status: call.answeredAt ? 'ENDED' : 'MISSED',
        endedAt: now,
        endReason: reason,
      },
    });
  }

  async listCallHistory(userId: string, limit: number = 30) {
    return this.prisma.calls.findMany({
      where: {
        participants: { some: { userId } },
      },
      orderBy: { startedAt: 'desc' },
      take: limit,
      include: { participants: true },
    });
  }
}
