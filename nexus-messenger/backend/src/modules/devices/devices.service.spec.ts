import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DeviceKeyType } from '@prisma/client';
import { DevicesService } from './devices.service';
import { PrismaService } from '../../infrastructure/database/prisma.service';

describe('DevicesService', () => {
  const auth = {
    userId: 'user-owner',
    deviceId: 'device-1',
    sessionId: 'session-1',
    username: 'ahmed',
  };

  it('rejects key upload when user does not own the device', async () => {
    const mockPrisma = {
      device: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'device-2',
          userId: 'another-user',
          isRevoked: false,
        }),
      },
    } as unknown as PrismaService;

    const service = new DevicesService(mockPrisma);

    await expect(
      service.uploadKeys(auth, 'device-2', {
        keys: [
          {
            keyType: DeviceKeyType.IDENTITY_PUBLIC,
            publicKey: 'BBBBBBBBBBBBBBBBBBBBBBBB',
          },
        ],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects PEM private key material uploaded by mistake', async () => {
    const mockPrisma = {
      device: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'device-1',
          userId: 'user-owner',
          isRevoked: false,
        }),
      },
    } as unknown as PrismaService;

    const service = new DevicesService(mockPrisma);

    await expect(
      service.uploadKeys(auth, 'device-1', {
        keys: [
          {
            keyType: DeviceKeyType.IDENTITY_PUBLIC,
            publicKey: '-----BEGIN PRIVATE KEY-----\nMIIE...',
          },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
