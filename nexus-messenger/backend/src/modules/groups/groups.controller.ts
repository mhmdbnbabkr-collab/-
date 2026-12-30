import { Body, Controller, Delete, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthContext } from '../../common/types/auth-context';
import { CreateGroupDto, CreateGroupInviteDto, UpdateMemberRoleDto } from './dto/group.dto';
import { GroupsService } from './groups.service';

@Controller('api/v1/groups')
@UseGuards(JwtAuthGuard)
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Post()
  createGroup(@CurrentUser() user: AuthContext, @Body() dto: CreateGroupDto) {
    return this.groupsService.createGroup(user.userId, dto);
  }

  @Patch(':groupId/members/role')
  updateRole(
    @CurrentUser() user: AuthContext,
    @Param('groupId') groupId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.groupsService.updateMemberRole(groupId, user.userId, dto);
  }

  @Delete(':groupId/members/:targetUserId')
  removeMember(
    @CurrentUser() user: AuthContext,
    @Param('groupId') groupId: string,
    @Param('targetUserId') targetUserId: string,
  ) {
    return this.groupsService.removeMember(groupId, user.userId, targetUserId);
  }

  @Post(':groupId/invitations')
  createInvite(
    @CurrentUser() user: AuthContext,
    @Param('groupId') groupId: string,
    @Body() dto: CreateGroupInviteDto,
  ) {
    return this.groupsService.createInvite(groupId, user.userId, dto);
  }
}
