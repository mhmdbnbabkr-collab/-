import { ForbiddenException } from '@nestjs/common';
import { GroupsService } from './groups.service';
import { GroupRoleDto } from './dto/group.dto';

describe('GroupsService RBAC', () => {
  it('prevents non-admins from creating invites and admins from removing admins', async () => {
    const prismaMock = {
      groupMembers: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({ groupId: 'g1', userId: 'u-member', role: GroupRoleDto.MEMBER })
          .mockResolvedValueOnce({ groupId: 'g1', userId: 'u-admin', role: GroupRoleDto.ADMIN })
          .mockResolvedValueOnce({ groupId: 'g1', userId: 'u-admin-2', role: GroupRoleDto.ADMIN }),
      },
    };
    const service = new GroupsService(prismaMock as any);

    await expect(
      service.createInvite('g1', 'u-member', { maxUses: 1, ttlMinutes: 30 }),
    ).rejects.toThrow(ForbiddenException);

    await expect(service.removeMember('g1', 'u-admin', 'u-admin-2')).rejects.toThrow(ForbiddenException);
  });
});
