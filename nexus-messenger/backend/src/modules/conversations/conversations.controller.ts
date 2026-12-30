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
import { ConversationsService } from './conversations.service';
import {
  AddConversationMembersDto,
  CreateDirectConversationDto,
  CreateGroupConversationDto,
  ListConversationsQueryDto,
} from './dto/conversation.dto';

@ApiTags('Conversations')
@ApiBearerAuth()
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversationsService: ConversationsService) {}

  @Post('direct')
  @ApiOperation({ summary: 'Create or reuse a direct conversation with a user' })
  createDirect(
    @CurrentUser() auth: AuthContext,
    @Body() dto: CreateDirectConversationDto,
  ) {
    return this.conversationsService.createDirect(auth, dto);
  }

  @Post('group')
  @ApiOperation({ summary: 'Create a group conversation' })
  createGroup(
    @CurrentUser() auth: AuthContext,
    @Body() dto: CreateGroupConversationDto,
  ) {
    return this.conversationsService.createGroup(auth, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List conversations for the authenticated user' })
  listMine(
    @CurrentUser() auth: AuthContext,
    @Query() query: ListConversationsQueryDto,
  ) {
    return this.conversationsService.listMyConversations(auth, query.limit);
  }

  @Get(':conversationId')
  @ApiOperation({ summary: 'Get conversation details (members only)' })
  getById(
    @CurrentUser() auth: AuthContext,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
  ) {
    return this.conversationsService.getById(auth, conversationId);
  }

  @Post(':conversationId/members')
  @ApiOperation({ summary: 'Add members to a group conversation (owner/admin only)' })
  addMembers(
    @CurrentUser() auth: AuthContext,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Body() dto: AddConversationMembersDto,
  ) {
    return this.conversationsService.addMembers(auth, conversationId, dto);
  }

  @Delete(':conversationId/members/:userId')
  @ApiOperation({ summary: 'Remove a member or leave a group conversation' })
  removeMember(
    @CurrentUser() auth: AuthContext,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ) {
    return this.conversationsService.removeMember(auth, conversationId, userId);
  }
}
