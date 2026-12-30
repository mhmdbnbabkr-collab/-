import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DeviceKeyType } from '@prisma/client';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthContext } from '../../common/types/auth-context';
import { RegisterDeviceDto, UploadDeviceKeysDto } from './dto/device.dto';

@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  async listMyDevices(auth: AuthContext) {
    const devices = await this.prisma.device.findMany({
      where: { userId: auth.userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        deviceName: true,
        platform: true,
        appVersion: true,
        osVersion: true,
        identityKey: true,
        isRevoked: true,
        revokedAt: true,
        lastSeenAt: true,
        createdAt: true,
        _count: {
          select: {
            sessions: {
              where: {
                revokedAt: null,
                expiresAt: { gt: new Date() },
              },
            },
          },
        },
      },
    });

    return devices.map((d) => ({
      id: d.id,
      deviceName: d.deviceName,
      platform: d.platform,
      appVersion: d.appVersion,
      osVersion: d.osVersion,
      hasIdentityKey: Boolean(d.identityKey),
      isCurrentDevice: d.id === auth.deviceId,
      isRevoked: d.isRevoked,
      revokedAt: d.revokedAt,
      activeSessions: d._count.sessions,
      lastSeenAt: d.lastSeenAt,
      createdAt: d.createdAt,
    }));
  }

  async registerDevice(auth: AuthContext, dto: RegisterDeviceDto) {
    const fingerprint = dto.deviceFingerprint?.trim();

    if (fingerprint) {
      const existing = await this.prisma.device.findUnique({
        where: {
          userId_deviceFingerprint: {
            userId: auth.userId,
            deviceFingerprint: fingerprint,
          },
        },
      });
      if (existing) {
        return this.prisma.device.update({
          where: { id: existing.id },
          data: {
            deviceName: dto.deviceName.trim(),
            appVersion: dto.appVersion?.trim() ?? existing.appVersion,
            osVersion: dto.osVersion?.trim() ?? existing.osVersion,
            isRevoked: false,
            revokedAt: null,
            lastSeenAt: new Date(),
            ...(dto.identityPublicKey
              ? { identityKey: dto.identityPublicKey.trim() }
              : {}),
          },
          select: {
            id: true,
            deviceName: true,
            platform: true,
            isRevoked: true,
            createdAt: true,
          },
        });
      }
    }

    return this.prisma.device.create({
      data: {
        userId: auth.userId,
        deviceName: dto.deviceName.trim(),
        platform: dto.platform?.trim().toLowerCase() || 'android',
        deviceFingerprint: fingerprint ?? null,
        appVersion: dto.appVersion?.trim() ?? null,
        osVersion: dto.osVersion?.trim() ?? null,
        identityKey: dto.identityPublicKey?.trim() ?? null,
        lastSeenAt: new Date(),
      },
      select: {
        id: true,
        deviceName: true,
        platform: true,
        isRevoked: true,
        createdAt: true,
      },
    });
  }

  async uploadKeys(
    auth: AuthContext,
    deviceId: string,
    dto: UploadDeviceKeysDto,
  ) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      select: { id: true, userId: true, isRevoked: true },
    });

    if (!device) {
      throw new NotFoundException('Device not found');
    }
    if (device.userId !== auth.userId) {
      throw new ForbiddenException('You cannot modify keys for another user device');
    }
    if (device.isRevoked) {
      throw new BadRequestException('Cannot upload keys to a revoked device');
    }
    if (dto.keys.length === 0) {
      throw new BadRequestException('At least one public key is required');
    }

    // Safety check: reject PEM private key headers if mistakenly submitted by a client.
    for (const key of dto.keys) {
      if (/PRIVATE KEY/i.test(key.publicKey)) {
        throw new BadRequestException(
          'Private keys must never be uploaded to the server',
        );
      }
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.keys) {
        if (
          item.keyType === DeviceKeyType.IDENTITY_PUBLIC ||
          item.keyType === DeviceKeyType.SIGNED_PREKEY
        ) {
          await tx.deviceKey.updateMany({
            where: {
              deviceId,
              keyType: item.keyType,
              isActive: true,
            },
            data: { isActive: false, rotatedAt: now },
          });
        }

        await tx.deviceKey.create({
          data: {
            deviceId,
            keyType: item.keyType,
            keyId: item.keyId ?? null,
            publicKey: item.publicKey.trim(),
            signature: item.signature?.trim() ?? null,
            algorithm: item.algorithm?.trim().toLowerCase() || 'x25519',
            isActive: true,
          },
        });

        if (item.keyType === DeviceKeyType.IDENTITY_PUBLIC) {
          await tx.device.update({
            where: { id: deviceId },
            data: { identityKey: item.publicKey.trim() },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          userId: auth.userId,
          deviceId,
          action: 'DEVICE_KEYS_UPLOADED',
          metadata: { keyCount: dto.keys.length },
        },
      });
    });

    return { uploaded: dto.keys.length, deviceId };
  }

  async getUserPublicKeyBundles(targetUserId: string) {
    const devices = await this.prisma.device.findMany({
      where: { userId: targetUserId, isRevoked: false },
      select: {
        id: true,
        platform: true,
        identityKey: true,
        keys: {
          where: { isActive: true, consumedAt: null },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            keyType: true,
            keyId: true,
            publicKey: true,
            signature: true,
            algorithm: true,
            createdAt: true,
          },
        },
      },
    });

    return {
      userId: targetUserId,
      devices: devices.map((d) => ({
        deviceId: d.id,
        platform: d.platform,
        identityPublicKey: d.identityKey,
        keys: d.keys,
      })),
    };
  }

  async revokeDevice(auth: AuthContext, deviceId: string) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      select: { id: true, userId: true, isRevoked: true },
    });

    if (!device) {
      throw new NotFoundException('Device not found');
    }
    if (device.userId !== auth.userId) {
      throw new ForbiddenException('You cannot revoke another user device');
    }

    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      await tx.device.update({
        where: { id: deviceId },
        data: { isRevoked: true, revokedAt: now },
      });

      const revokedSessions = await tx.deviceSession.updateMany({
        where: { deviceId, revokedAt: null },
        data: { revokedAt: now },
      });

      await tx.deviceKey.updateMany({
        where: { deviceId, isActive: true },
        data: { isActive: false, rotatedAt: now },
      });

      await tx.auditLog.create({
        data: {
          userId: auth.userId,
          deviceId,
          action: 'DEVICE_REVOKED',
          metadata: { revokedSessions: revokedSessions.count },
        },
      });

      return revokedSessions;
    });

    return {
      deviceId,
      revoked: true,
      revokedSessions: result.count,
    };
  }
}
