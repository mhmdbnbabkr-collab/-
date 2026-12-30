import { IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';

export class CreateStickerPackDto {
  @IsString()
  @Matches(/^[a-z0-9-]+$/, { message: 'slug must be lowercase alphanumeric with hyphens' })
  slug!: string;

  @IsString()
  title!: string;

  @IsString()
  author!: string;

  @IsString()
  licenseNote!: string;

  @IsOptional()
  @IsBoolean()
  isAnimated?: boolean;
}

export class ToggleFavoriteStickerDto {
  @IsUUID()
  stickerId!: string;
}

export class GifSearchQueryDto {
  @IsString()
  query!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;

  @IsOptional()
  @IsString()
  cursor?: string;
}

export class SyncRecentEmojisDto {
  @IsArray()
  @IsString({ each: true })
  emojis!: string[];
}
