import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthContext } from '../../common/types/auth-context';
import { InitiateCallDto, UpdateCallMediaStateDto } from './dto/call.dto';
import { CallsService } from './calls.service';

@Controller('api/v1/calls')
@UseGuards(JwtAuthGuard)
export class CallsController {
  constructor(private readonly callsService: CallsService) {}

  @Get('history')
  history(@CurrentUser() user: AuthContext) {
    return this.callsService.listCallHistory(user.userId);
  }

  @Post('initiate')
  initiate(@CurrentUser() user: AuthContext, @Body() dto: InitiateCallDto) {
    return this.callsService.initiateCall(user.userId, user.deviceId ?? null, dto);
  }

  @Patch(':callId/media')
  updateMedia(
    @CurrentUser() user: AuthContext,
    @Param('callId') callId: string,
    @Body() dto: UpdateCallMediaStateDto,
  ) {
    return this.callsService.updateMediaState(callId, user.userId, dto);
  }

  @Post(':callId/end')
  end(@CurrentUser() user: AuthContext, @Param('callId') callId: string) {
    return this.callsService.endCall(callId, user.userId);
  }
}
