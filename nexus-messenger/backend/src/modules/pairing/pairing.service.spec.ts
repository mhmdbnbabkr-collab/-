import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PairingService } from './pairing.service';
import { PairingPurposeDto } from './dto/pairing.dto';

describe('PairingService', () => {
  const createPrismaMock = () => {
    const store = new Map<string, any>();
    return {
      pairingSessions: {
        create: jest.fn(async ({ data }) => {
          const record = { id: 'sess-1', ...data };
          store.set(record.id, record);
          return record;
        }),
        findUnique: jest.fn(async ({ where: { id } }) => store.get(id) ?? null),
        update: jest.fn(async ({ where: { id }, data }) => {
          const current = store.get(id);
          const next = { ...current, ...data };
          store.set(id, next);
          return next;
        }),
        updateMany: jest.fn(async ({ where, data }) => {
          const current = store.get(where.id);
          if (!current || current.status !== where.status || current.expiresAt <= where.expiresAt.gt) {
            return { count: 0 };
          }
          store.set(where.id, { ...current, ...data });
          return { count: 1 };
        }),
      },
      $transaction: jest.fn(async (cb: (tx: any) => Promise<any>) => cb(prismaMock)),
    };
  };

  let prismaMock: ReturnType<typeof createPrismaMock>;
  let service: PairingService;

  beforeEach(() => {
    prismaMock = createPrismaMock();
    service = new PairingService(prismaMock as any);
  });

  it('creates a short-lived pairing session without persisting raw nonce', async () => {
    const created = await service.createSession('user-1', {
      deviceId: '11111111-1111-4111-8111-111111111111',
      purpose: PairingPurposeDto.DEVICE_LINK,
    });

    expect(created.nonce).toBeTruthy();
    const saved = prismaMock.pairingSessions.create.mock.calls[0][0].data;
    expect(saved.nonceHash).not.toBe(created.nonce);
    expect(new Date(created.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it('consumes a valid session once and rejects replay attempts', async () => {
    const created = await service.createSession('user-1', {
      deviceId: '11111111-1111-4111-8111-111111111111',
      purpose: PairingPurposeDto.LOCAL_PAIRING,
    });

    const first = await service.confirmAndConsume('user-2', {
      sessionId: created.sessionId,
      nonce: created.nonce,
      targetDeviceId: '22222222-2222-4222-8222-222222222222',
    });
    expect(first.status).toBe('CONSUMED');

    await expect(
      service.confirmAndConsume('user-2', {
        sessionId: created.sessionId,
        nonce: created.nonce,
        targetDeviceId: '22222222-2222-4222-8222-222222222222',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects invalid nonce and expired session', async () => {
    const created = await service.createSession('user-1', {
      deviceId: '11111111-1111-4111-8111-111111111111',
      purpose: PairingPurposeDto.CONTACT_ADD,
    });

    await expect(
      service.confirmAndConsume('user-2', {
        sessionId: created.sessionId,
        nonce: 'wrong-nonce',
        targetDeviceId: '22222222-2222-4222-8222-222222222222',
      }),
    ).rejects.toThrow(BadRequestException);

    const saved = await prismaMock.pairingSessions.findUnique({ where: { id: created.sessionId } });
    saved.expiresAt = new Date(Date.now() - 1000);

    await expect(
      service.confirmAndConsume('user-2', {
        sessionId: created.sessionId,
        nonce: created.nonce,
        targetDeviceId: '22222222-2222-4222-8222-222222222222',
      }),
    ).rejects.toThrow(BadRequestException);

    const notFound = await service.confirmAndConsume('user-2', {
      sessionId: 'missing',
      nonce: created.nonce,
      targetDeviceId: '22222222-2222-4222-8222-222222222222',
    }).catch((e) => e);
    expect(notFound).toBeInstanceOf(NotFoundException);
  });
});
