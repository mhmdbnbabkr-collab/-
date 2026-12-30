import { Module, forwardRef } from '@nestjs/common';
import { WebsocketModule } from '../../infrastructure/websocket/websocket.module';
import { ConversationsModule } from '../conversations/conversations.module';
import { MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';

@Module({
  imports: [ConversationsModule, forwardRef(() => WebsocketModule)],
  controllers: [MessagesController],
  providers: [MessagesService],
  exports: [MessagesService],
})
export class MessagesModule {}
