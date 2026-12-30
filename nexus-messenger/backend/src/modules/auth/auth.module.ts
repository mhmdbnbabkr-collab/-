import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordService } from './services/password.service';
import { TokenService } from './services/token.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('JWT_ACCESS_SECRET');
        const nodeEnv = config.get<string>('NODE_ENV', 'development');
        if (!secret || secret.length < 32) {
          if (nodeEnv === 'production') {
            throw new Error(
              'JWT_ACCESS_SECRET must be set to a strong secret (>= 32 chars) in production.',
            );
          }
        }
        return {
          secret: secret || 'nexus-dev-only-jwt-secret-change-in-production-32bytes',
          signOptions: {
            algorithm: 'HS256',
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PasswordService, TokenService],
  exports: [AuthService, JwtModule, PasswordService, TokenService],
})
export class AuthModule {}
