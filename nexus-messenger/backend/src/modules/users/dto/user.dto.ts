import { ApiPropertyOptional } from '@nestjs/swagger';
import { PrivacyVisibility } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Ahmed Hassan' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  displayName?: string;

  @ApiPropertyOptional({ example: 'Building resilient messaging systems.' })
  @IsOptional()
  @IsString()
  @MaxLength(280)
  bio?: string;

  @ApiPropertyOptional({ example: 'Available' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  statusText?: string;

  @ApiPropertyOptional({ enum: PrivacyVisibility })
  @IsOptional()
  @IsEnum(PrivacyVisibility)
  lastSeenVisibility?: PrivacyVisibility;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  readReceiptsEnabled?: boolean;
}
