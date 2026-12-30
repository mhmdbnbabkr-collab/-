import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthContext } from '../../common/types/auth-context';
import {
  ListMessagesQueryDto,
  MessageReceiptDto,
  SendMessageDto,
} from './dto/message.dto';
import { MessagesService } from './messages.service';

@ApiTags('Messages')
@ApiBearerAuth()
@Controller()
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Post('conversations/:conversationId/messages')
  @ApiOperation({ summary: 'Send an encrypted message envelope (idempotent by clientMessageId)' })
  sendMessage(
    @CurrentUser() auth: AuthContext,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.messagesService.sendMessage(auth, conversationId, dto);
  }

  @Get('conversations/:conversationId/messages')
  @ApiOperation({ summary: 'List message history or catch-up sync via afterSequence' })
  listMessages(
    @CurrentUser() auth: AuthContext,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Query() query: ListMessagesQueryDto,
  ) {
    return this.messagesService.listMessages(auth, conversationId, query);
  }

  @Post('messages/:messageId/receipts')
  @ApiOperation({ summary: 'Record per-device DELIVERED or READ receipt for a message' })
  recordReceipt(
    @CurrentUser() auth: AuthContext,
    @Param('messageId', new ParseUUIDPipe()) messageId: string,
    @Body() dto: MessageReceiptDto,
  ) {
    return this.messagesService.recordReceipt(auth, messageId, dto);
  }

  @Delete('messages/:messageId')
  @ApiOperation({ summary: 'Soft-delete a message (sender or group admin/owner)' })
  deleteMessage(
    @CurrentUser() auth: AuthContext,
    @Param('messageId', new ParseUUIDPipe()) messageId: string,
  ) {
    return this.messagesService.deleteMessage(auth, messageId);
  }
}
