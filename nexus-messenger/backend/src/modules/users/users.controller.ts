import { Body, Controller, Get, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthContext } from '../../common/types/auth-context';
import { UpdateProfileDto } from './dto/user.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile' })
  getMyProfile(@CurrentUser() auth: AuthContext) {
    return this.usersService.getMyProfile(auth);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update authenticated user profile and privacy preferences' })
  updateMyProfile(
    @CurrentUser() auth: AuthContext,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateMyProfile(auth, dto);
  }

  @Get('search')
  @ApiOperation({ summary: 'Search active users by username prefix' })
  @ApiQuery({ name: 'q', required: true, example: 'ahmed' })
  search(@CurrentUser() auth: AuthContext, @Query('q') query = '') {
    return this.usersService.searchByUsername(auth, query);
  }
}
