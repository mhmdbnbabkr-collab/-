import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthContext } from '../../common/types/auth-context';
import { CompleteUploadDto, InitUploadDto } from './dto/media.dto';
import { MediaService } from './media.service';

@Controller('api/v1/media')
@UseGuards(JwtAuthGuard)
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('uploads/init')
  initUpload(@CurrentUser() user: AuthContext, @Body() dto: InitUploadDto) {
    return this.mediaService.initUpload(user.userId, dto);
  }

  @Post('uploads/complete')
  completeUpload(@CurrentUser() user: AuthContext, @Body() dto: CompleteUploadDto) {
    return this.mediaService.completeUpload(user.userId, dto);
  }
}
