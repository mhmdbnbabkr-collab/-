import { Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../../modules/auth/auth.module';
import { ConversationsModule } from '../../modules/conversations/conversations.module';
import { MessagesModule } from '../../modules/messages/messages.module';
import { NexusGateway } from './nexus.gateway';
import { WsAuthService } from './ws-auth.service';

@Module({
  imports: [AuthModule, ConversationsModule, forwardRef(() => MessagesModule)],
  providers: [WsAuthService, NexusGateway],
  exports: [NexusGateway],
})
export class WebsocketModule {}
