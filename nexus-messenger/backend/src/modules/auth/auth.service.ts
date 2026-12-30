import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeviceKeyType, OtpChannel, OtpPurpose, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { AuthContext } from '../../common/types/auth-context';
import {
  DeviceInfoDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  RequestOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { PasswordService } from './services/password.service';
import { TokenService } from './services/token.service';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export interface AuthResponse {
  user: {
    id: string;
    username: string;
    displayName: string;
    email: string | null;
    phone: string | null;
    emailVerifiedAt: Date | null;
    phoneVerifiedAt: Date | null;
  };
  device: {
    id: string;
    deviceName: string;
    platform: string;
    hasIdentityKey: boolean;
  };
  tokens: {
    accessToken: string;
    refreshToken: string;
    tokenType: 'Bearer';
    expiresIn: number;
    refreshExpiresAt: Date;
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly otpTtlSeconds: number;
  private readonly otpMaxAttempts: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly config: ConfigService,
  ) {
    this.otpTtlSeconds = this.readPositiveInt('OTP_TTL_SECONDS', 300);
    this.otpMaxAttempts = this.readPositiveInt('OTP_MAX_ATTEMPTS', 5);
  }

  async register(dto: RegisterDto, meta: RequestMeta): Promise<AuthResponse> {
    const username = dto.username.trim().toLowerCase();
    const email = dto.email?.trim().toLowerCase() ?? null;
    const phone = dto.phone?.trim() ?? null;

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username },
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
      select: { username: true, email: true, phone: true },
    });

    if (existing) {
      if (existing.username === username) {
        throw new ConflictException('Username is already taken');
      }
      if (email && existing.email === email) {
        throw new ConflictException('Email is already registered');
      }
      if (phone && existing.phone === phone) {
        throw new ConflictException('Phone number is already registered');
      }
    }

    const passwordHash = await this.passwordService.hash(dto.password);
    const sessionId = randomUUID();

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          username,
          email,
          phone,
          displayName: dto.displayName.trim(),
          passwordHash,
          profile: {
            create: {},
          },
        },
        select: {
          id: true,
          username: true,
          displayName: true,
          email: true,
          phone: true,
          emailVerifiedAt: true,
          phoneVerifiedAt: true,
        },
      });

      const device = await tx.device.create({
        data: {
          userId: user.id,
          deviceName: dto.deviceName.trim(),
          platform: dto.platform?.trim().toLowerCase() || 'android',
          deviceFingerprint: dto.deviceFingerprint?.trim() ?? null,
          appVersion: dto.appVersion?.trim() ?? null,
          osVersion: dto.osVersion?.trim() ?? null,
          identityKey: dto.identityPublicKey?.trim() ?? null,
          lastSeenAt: new Date(),
          ...(dto.identityPublicKey
            ? {
                keys: {
                  create: {
                    keyType: DeviceKeyType.IDENTITY_PUBLIC,
                    publicKey: dto.identityPublicKey.trim(),
                    algorithm: 'x25519',
                  },
                },
              }
            : {}),
        },
        select: {
          id: true,
          deviceName: true,
          platform: true,
          identityKey: true,
        },
      });

      const issued = await this.tokenService.issueTokenPair({
        userId: user.id,
        deviceId: device.id,
        sessionId,
        username: user.username,
      });

      await tx.deviceSession.create({
        data: {
          id: sessionId,
          userId: user.id,
          deviceId: device.id,
          refreshTokenHash: issued.refreshTokenHash,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
          expiresAt: issued.refreshTokenExpiresAt,
        },
      });

      await this.writeAuditLog(tx, {
        userId: user.id,
        deviceId: device.id,
        action: 'AUTH_REGISTER',
        meta,
      });

      return { user, device, issued };
    });

    return {
      user: result.user,
      device: {
        id: result.device.id,
        deviceName: result.device.deviceName,
        platform: result.device.platform,
        hasIdentityKey: Boolean(result.device.identityKey),
      },
      tokens: {
        accessToken: result.issued.accessToken,
        refreshToken: result.issued.refreshToken,
        tokenType: 'Bearer',
        expiresIn: result.issued.accessTokenExpiresIn,
        refreshExpiresAt: result.issued.refreshTokenExpiresAt,
      },
    };
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<AuthResponse> {
    const normalized = dto.identifier.trim().toLowerCase();

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { username: normalized },
          { email: normalized },
          { phone: dto.identifier.trim() },
        ],
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        phone: true,
        passwordHash: true,
        isActive: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const validPassword = await this.passwordService.verify(
      dto.password,
      user.passwordHash,
    );
    if (!validPassword) {
      await this.prisma.auditLog.create({
        data: {
          userId: user.id,
          action: 'AUTH_LOGIN_FAILED',
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
        },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    const sessionId = randomUUID();

    const result = await this.prisma.$transaction(async (tx) => {
      const device = await this.upsertDevice(tx, user.id, dto);

      const issued = await this.tokenService.issueTokenPair({
        userId: user.id,
        deviceId: device.id,
        sessionId,
        username: user.username,
      });

      await tx.deviceSession.create({
        data: {
          id: sessionId,
          userId: user.id,
          deviceId: device.id,
          refreshTokenHash: issued.refreshTokenHash,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
          expiresAt: issued.refreshTokenExpiresAt,
        },
      });

      await this.writeAuditLog(tx, {
        userId: user.id,
        deviceId: device.id,
        action: 'AUTH_LOGIN',
        meta,
      });

      return { device, issued };
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        email: user.email,
        phone: user.phone,
        emailVerifiedAt: user.emailVerifiedAt,
        phoneVerifiedAt: user.phoneVerifiedAt,
      },
      device: {
        id: result.device.id,
        deviceName: result.device.deviceName,
        platform: result.device.platform,
        hasIdentityKey: Boolean(result.device.identityKey),
      },
      tokens: {
        accessToken: result.issued.accessToken,
        refreshToken: result.issued.refreshToken,
        tokenType: 'Bearer',
        expiresIn: result.issued.accessTokenExpiresIn,
        refreshExpiresAt: result.issued.refreshTokenExpiresAt,
      },
    };
  }

  async refresh(dto: RefreshTokenDto, meta: RequestMeta) {
    const candidateHash = this.tokenService.hashSecret(dto.refreshToken);

    const session = await this.prisma.deviceSession.findUnique({
      where: { refreshTokenHash: candidateHash },
      include: {
        user: { select: { id: true, username: true, isActive: true } },
        device: { select: { id: true, isRevoked: true } },
      },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now() ||
      !session.user.isActive ||
      session.device.isRevoked
    ) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const rotated = await this.tokenService.issueTokenPair({
      userId: session.userId,
      deviceId: session.deviceId,
      sessionId: session.id,
      username: session.user.username,
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.deviceSession.update({
        where: { id: session.id },
        data: {
          refreshTokenHash: rotated.refreshTokenHash,
          expiresAt: rotated.refreshTokenExpiresAt,
          lastUsedAt: new Date(),
          ipAddress: meta.ipAddress ?? session.ipAddress,
          userAgent: meta.userAgent ?? session.userAgent,
        },
      });

      await tx.device.update({
        where: { id: session.deviceId },
        data: { lastSeenAt: new Date() },
      });

      await this.writeAuditLog(tx, {
        userId: session.userId,
        deviceId: session.deviceId,
        action: 'AUTH_TOKEN_ROTATED',
        meta,
      });
    });

    return {
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
      tokenType: 'Bearer' as const,
      expiresIn: rotated.accessTokenExpiresIn,
      refreshExpiresAt: rotated.refreshTokenExpiresAt,
    };
  }

  async logout(auth: AuthContext, meta: RequestMeta): Promise<{ success: true }> {
    await this.prisma.$transaction(async (tx) => {
      await tx.deviceSession.updateMany({
        where: { id: auth.sessionId, userId: auth.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.writeAuditLog(tx, {
        userId: auth.userId,
        deviceId: auth.deviceId,
        action: 'AUTH_LOGOUT',
        meta,
      });
    });
    return { success: true };
  }

  async logoutAll(
    auth: AuthContext,
    meta: RequestMeta,
  ): Promise<{ revokedCount: number }> {
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.deviceSession.updateMany({
        where: { userId: auth.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.writeAuditLog(tx, {
        userId: auth.userId,
        deviceId: auth.deviceId,
        action: 'AUTH_LOGOUT_ALL',
        meta,
        metadata: { revokedCount: updated.count },
      });

      return updated;
    });

    return { revokedCount: result.count };
  }

  async requestOtp(dto: RequestOtpDto) {
    const target =
      dto.channel === OtpChannel.EMAIL
        ? dto.target.trim().toLowerCase()
        : dto.target.trim();

    const code = this.tokenService.generateOtpCode();
    const codeHash = this.tokenService.hashSecret(code);
    const expiresAt = new Date(Date.now() + this.otpTtlSeconds * 1000);

    const user = await this.prisma.user.findFirst({
      where:
        dto.channel === OtpChannel.EMAIL ? { email: target } : { phone: target },
      select: { id: true },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.otpChallenge.updateMany({
        where: { target, purpose: dto.purpose, consumedAt: null },
        data: { consumedAt: new Date() },
      });

      await tx.otpChallenge.create({
        data: {
          userId: user?.id ?? null,
          channel: dto.channel,
          target,
          purpose: dto.purpose,
          codeHash,
          maxAttempts: this.otpMaxAttempts,
          expiresAt,
        },
      });
    });

    // External email/SMS provider integration belongs in a dedicated notification adapter.
    // Never return raw OTP codes in production responses.
    const isDev = this.config.get<string>('NODE_ENV', 'development') === 'development';
    if (isDev) {
      this.logger.warn(
        `[DEV ONLY] OTP generated for ${dto.channel}:${target} (${dto.purpose}) — code=${code}`,
      );
    }

    return {
      sent: true,
      channel: dto.channel,
      purpose: dto.purpose,
      expiresAt,
    };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const target =
      dto.channel === OtpChannel.EMAIL
        ? dto.target.trim().toLowerCase()
        : dto.target.trim();

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        target,
        channel: dto.channel,
        purpose: dto.purpose,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge || challenge.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('OTP challenge is invalid or expired');
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      throw new UnauthorizedException('Maximum OTP verification attempts exceeded');
    }

    const matches = this.tokenService.constantTimeHashEquals(
      challenge.codeHash,
      dto.code,
    );

    if (!matches) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid OTP code');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.otpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      });

      if (challenge.userId && dto.purpose === OtpPurpose.VERIFY_EMAIL) {
        await tx.user.update({
          where: { id: challenge.userId },
          data: { emailVerifiedAt: new Date() },
        });
      } else if (challenge.userId && dto.purpose === OtpPurpose.VERIFY_PHONE) {
        await tx.user.update({
          where: { id: challenge.userId },
          data: { phoneVerifiedAt: new Date() },
        });
      }
    });

    return {
      verified: true,
      channel: dto.channel,
      purpose: dto.purpose,
    };
  }

  async me(auth: AuthContext) {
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
        createdAt: true,
        profile: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User account no longer exists');
    }

    return {
      user,
      currentDeviceId: auth.deviceId,
      currentSessionId: auth.sessionId,
    };
  }

  private async upsertDevice(
    tx: Prisma.TransactionClient,
    userId: string,
    dto: DeviceInfoDto,
  ) {
    const fingerprint = dto.deviceFingerprint?.trim();

    if (fingerprint) {
      const existing = await tx.device.findUnique({
        where: { userId_deviceFingerprint: { userId, deviceFingerprint: fingerprint } },
      });

      if (existing) {
        return tx.device.update({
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
            identityKey: true,
          },
        });
      }
    }

    return tx.device.create({
      data: {
        userId,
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
        identityKey: true,
      },
    });
  }

  private async writeAuditLog(
    tx: Prisma.TransactionClient,
    params: {
      userId: string;
      deviceId: string;
      action: string;
      meta: RequestMeta;
      metadata?: Prisma.InputJsonValue;
    },
  ) {
    await tx.auditLog.create({
      data: {
        userId: params.userId,
        deviceId: params.deviceId,
        action: params.action,
        ipAddress: params.meta.ipAddress ?? null,
        userAgent: params.meta.userAgent ?? null,
        metadata: params.metadata,
      },
    });
  }

  private readPositiveInt(key: string, fallback: number): number {
    const raw = this.config.get<string | number>(key);
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  }
}
