import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthContext } from '../../common/types/auth-context';
import { CreateStickerPackDto, GifSearchQueryDto, ToggleFavoriteStickerDto } from './dto/sticker.dto';
import { StickersService } from './stickers.service';

@Controller('api/v1/stickers')
@UseGuards(JwtAuthGuard)
export class StickersController {
  constructor(private readonly stickersService: StickersService) {}

  @Get('packs')
  listPacks() {
    return this.stickersService.listPacks();
  }

  @Post('packs')
  createPack(@Body() dto: CreateStickerPackDto) {
    return this.stickersService.createPack(dto);
  }

  @Post('favorites/toggle')
  toggleFavorite(@CurrentUser() user: AuthContext, @Body() dto: ToggleFavoriteStickerDto) {
    return this.stickersService.toggleFavorite(user.userId, dto);
  }

  @Get('gifs/search')
  searchGifs(@Query() dto: GifSearchQueryDto) {
    return this.stickersService.searchGifs(dto);
  }
}
