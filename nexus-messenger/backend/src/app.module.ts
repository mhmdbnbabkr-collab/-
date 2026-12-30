import { StatusesModule } from './modules/statuses/statuses.module';
import { CallsModule } from './modules/calls/calls.module';
import { StickersModule } from './modules/stickers/stickers.module';
import { MediaModule } from './modules/media/media.module';
import { GroupsModule } from './modules/groups/groups.module';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { HealthModule } from './common/health/health.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PrismaModule } from './infrastructure/database/prisma.module';
import { WebsocketModule } from './infrastructure/websocket/websocket.module';
import { AuthModule } from './modules/auth/auth.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { DevicesModule } from './modules/devices/devices.module';
import { MessagesModule } from './modules/messages/messages.module';
import { PairingModule } from './modules/pairing/pairing.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService, GroupsModule, MediaModule, StickersModule, CallsModule, StatusesModule],
      useFactory: (config: ConfigService) => {
        const ttl = Number(config.get('THROTTLE_TTL_MS', 60_000));
        const limit = Number(config.get('THROTTLE_LIMIT', 100));
        return [{ ttl: Number.isFinite(ttl) ? ttl : 60_000, limit: Number.isFinite(limit) ? limit : 100 }];
      },
    }),
    PrismaModule,
    WebsocketModule,
    HealthModule,
    AuthModule,
    UsersModule,
    DevicesModule,
    ConversationsModule,
    MessagesModule,
    PairingModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
