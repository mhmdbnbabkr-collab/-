import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { AccessTokenPayload } from '../../../common/types/auth-context';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  refreshTokenHash: string;
  accessTokenExpiresIn: number;
  refreshTokenExpiresAt: Date;
}

@Injectable()
export class TokenService {
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlSeconds: number;

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {
    this.accessTtlSeconds = this.readPositiveInt('JWT_ACCESS_TTL_SECONDS', 900);
    this.refreshTtlSeconds = this.readPositiveInt('JWT_REFRESH_TTL_SECONDS', 2592000);
  }

  async issueTokenPair(params: {
    userId: string;
    deviceId: string;
    sessionId: string;
    username: string;
  }): Promise<IssuedTokens> {
    const payload: AccessTokenPayload = {
      sub: params.userId,
      did: params.deviceId,
      sid: params.sessionId,
      usr: params.username,
      typ: 'access',
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      expiresIn: this.accessTtlSeconds,
    });

    const refreshToken = randomBytes(48).toString('base64url');
    const refreshTokenHash = this.hashSecret(refreshToken);
    const refreshTokenExpiresAt = new Date(
      Date.now() + this.refreshTtlSeconds * 1000,
    );

    return {
      accessToken,
      refreshToken,
      refreshTokenHash,
      accessTokenExpiresIn: this.accessTtlSeconds,
      refreshTokenExpiresAt,
    };
  }

  generateOtpCode(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0');
  }

  hashSecret(raw: string): string {
    return createHash('sha256').update(raw, 'utf8').digest('hex');
  }

  constantTimeHashEquals(expectedHex: string, candidateRaw: string): boolean {
    const expected = Buffer.from(expectedHex, 'hex');
    const candidate = Buffer.from(this.hashSecret(candidateRaw), 'hex');
    if (expected.length !== candidate.length || expected.length === 0) {
      return false;
    }
    return timingSafeEqual(expected, candidate);
  }

  private readPositiveInt(key: string, fallback: number): number {
    const raw = this.config.get<string | number>(key);
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  }
}
