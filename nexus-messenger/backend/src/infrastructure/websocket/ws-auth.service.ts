import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Socket } from 'socket.io';
import { AccessTokenPayload, AuthContext } from '../../common/types/auth-context';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class WsAuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async authenticateSocket(client: Socket): Promise<AuthContext> {
    const token = this.extractToken(client);
    if (!token) {
      throw new UnauthorizedException('Missing WebSocket access token');
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired WebSocket token');
    }

    if (payload.typ !== 'access' || !payload.sub || !payload.did || !payload.sid) {
      throw new UnauthorizedException('Malformed access token payload');
    }

    const session = await this.prisma.deviceSession.findUnique({
      where: { id: payload.sid },
      include: {
        device: { select: { isRevoked: true } },
        user: { select: { isActive: true, username: true } },
      },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now() ||
      session.userId !== payload.sub ||
      session.deviceId !== payload.did ||
      session.device.isRevoked ||
      !session.user.isActive
    ) {
      throw new UnauthorizedException('Session is revoked or expired');
    }

    return {
      userId: session.userId,
      deviceId: session.deviceId,
      sessionId: session.id,
      username: session.user.username,
    };
  }

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }

    const header = client.handshake.headers.authorization;
    if (typeof header === 'string' && header.trim()) {
      const [scheme, token] = header.split(' ');
      if (scheme?.toLowerCase() === 'bearer' && token) {
        return token.trim();
      }
    }
    return null;
  }
}
