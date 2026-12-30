import { IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export enum GroupRoleDto {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  MEMBER = 'MEMBER',
}

export class CreateGroupDto {
  @IsString()
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  initialMemberIds?: string[];
}

export class UpdateMemberRoleDto {
  @IsUUID()
  targetUserId!: string;

  @IsEnum(GroupRoleDto)
  role!: GroupRoleDto;
}

export class CreateGroupInviteDto {
  @IsInt()
  @Min(1)
  @Max(100)
  maxUses: number = 1;

  @IsInt()
  @Min(5)
  @Max(10080)
  ttlMinutes: number = 60;
}
