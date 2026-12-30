import { Body, Controller, Delete, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthContext } from '../../common/types/auth-context';
import { CreateStatusDto, MuteStatusAuthorDto, ReactStatusDto } from './dto/status.dto';
import { StatusesService } from './statuses.service';

@Controller('api/v1/statuses')
@UseGuards(JwtAuthGuard)
export class StatusesController {
  constructor(private readonly statusesService: StatusesService) {}

  @Post()
  create(@CurrentUser() user: AuthContext, @Body() dto: CreateStatusDto) {
    return this.statusesService.createStatus(user.userId, dto);
  }

  @Post(':statusId/view')
  view(@CurrentUser() user: AuthContext, @Param('statusId') statusId: string) {
    return this.statusesService.markViewed(statusId, user.userId);
  }

  @Post(':statusId/react')
  react(@CurrentUser() user: AuthContext, @Param('statusId') statusId: string, @Body() dto: ReactStatusDto) {
    return this.statusesService.react(statusId, user.userId, dto.emoji);
  }

  @Post('mute/toggle')
  muteToggle(@CurrentUser() user: AuthContext, @Body() dto: MuteStatusAuthorDto) {
    return this.statusesService.toggleMuteAuthor(user.userId, dto.targetUserId);
  }

  @Delete(':statusId')
  remove(@CurrentUser() user: AuthContext, @Param('statusId') statusId: string) {
    return this.statusesService.deleteStatus(statusId, user.userId);
  }
}
