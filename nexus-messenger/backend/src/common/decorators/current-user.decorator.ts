import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { AuthContext } from '../types/auth-context';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthContext => {
    const request = ctx.switchToHttp().getRequest<Request & { user?: AuthContext }>();
    if (!request.user) {
      throw new Error('AuthContext missing on request. Ensure JwtAuthGuard is active.');
    }
    return request.user;
  },
);
