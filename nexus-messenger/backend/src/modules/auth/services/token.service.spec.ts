import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from './token.service';

describe('TokenService', () => {
  const mockJwt = {
    signAsync: jest.fn().mockResolvedValue('signed.jwt.token'),
  } as unknown as JwtService;

  const mockConfig = {
    get: jest.fn((key: string) => {
      if (key === 'JWT_ACCESS_TTL_SECONDS') return '900';
      if (key === 'JWT_REFRESH_TTL_SECONDS') return '2592000';
      return undefined;
    }),
  } as unknown as ConfigService;

  const service = new TokenService(mockJwt, mockConfig);

  it('issues access token and hashed opaque refresh token pair', async () => {
    const pair = await service.issueTokenPair({
      userId: 'user-1',
      deviceId: 'device-1',
      sessionId: 'session-1',
      username: 'ahmed',
    });

    expect(pair.accessToken).toBe('signed.jwt.token');
    expect(pair.refreshToken.length).toBeGreaterThan(40);
    expect(pair.refreshTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(pair.refreshTokenHash).not.toBe(pair.refreshToken);
    expect(pair.accessTokenExpiresIn).toBe(900);
    expect(pair.refreshTokenExpiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('generates 6-digit OTP codes and validates via constant-time hash comparison', () => {
    const otp = service.generateOtpCode();
    expect(otp).toMatch(/^[0-9]{6}$/);

    const hash = service.hashSecret(otp);
    expect(service.constantTimeHashEquals(hash, otp)).toBe(true);
    expect(service.constantTimeHashEquals(hash, '000000' === otp ? '111111' : '000000')).toBe(false);
  });
});
