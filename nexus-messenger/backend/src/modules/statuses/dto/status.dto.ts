import { IsArray, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export enum StatusMediaTypeDto {
  TEXT = 'TEXT',
  IMAGE = 'IMAGE',
  VIDEO = 'VIDEO',
}

export enum StatusAudienceDto {
  CONTACTS = 'CONTACTS',
  CONTACTS_EXCEPT = 'CONTACTS_EXCEPT',
  ONLY_SHARE_WITH = 'ONLY_SHARE_WITH',
}

export class CreateStatusDto {
  @IsEnum(StatusMediaTypeDto)
  mediaType!: StatusMediaTypeDto;

  @IsOptional()
  @IsString()
  captionOrText?: string;

  @IsOptional()
  @IsUUID()
  attachmentId?: string;

  @IsOptional()
  @IsString()
  backgroundColor?: string;

  @IsEnum(StatusAudienceDto)
  audience: StatusAudienceDto = StatusAudienceDto.CONTACTS;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  audienceUserIds?: string[];

  @IsInt()
  @Min(1)
  @Max(168)
  ttlHours: number = 24;
}

export class ReactStatusDto {
  @IsString()
  emoji!: string;
}

export class MuteStatusAuthorDto {
  @IsUUID()
  targetUserId!: string;
}
