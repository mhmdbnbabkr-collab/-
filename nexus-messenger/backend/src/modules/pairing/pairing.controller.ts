import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthContext } from '../../common/types/auth-context';
import { ConfirmPairingSessionDto, CreatePairingSessionDto } from './dto/pairing.dto';
import { PairingService } from './pairing.service';

@Controller('api/v1/pairing')
@UseGuards(JwtAuthGuard)
export class PairingController {
  constructor(private readonly pairingService: PairingService) {}

  @Post('sessions')
  createSession(@CurrentUser() user: AuthContext, @Body() dto: CreatePairingSessionDto) {
    return this.pairingService.createSession(user.userId, dto);
  }

  @Post('confirm')
  confirmSession(@CurrentUser() user: AuthContext, @Body() dto: ConfirmPairingSessionDto) {
    return this.pairingService.confirmAndConsume(user.userId, dto);
  }

  @Post(':sessionId/revoke')
  revokeSession(@CurrentUser() user: AuthContext, @Param('sessionId') sessionId: string) {
    return this.pairingService.revokeSession(user.userId, sessionId);
  }
}
