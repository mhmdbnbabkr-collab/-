import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DeviceKeyType } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class RegisterDeviceDto {
  @ApiProperty({ example: 'Galaxy S24 Ultra' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  deviceName!: string;

  @ApiPropertyOptional({ default: 'android' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  platform?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceFingerprint?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  appVersion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  osVersion?: string;

  @ApiPropertyOptional({
    description: 'Base64-encoded public identity key (NEVER private keys)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  identityPublicKey?: string;
}

export class DevicePublicKeyItemDto {
  @ApiProperty({ enum: DeviceKeyType })
  @IsEnum(DeviceKeyType)
  keyType!: DeviceKeyType;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  keyId?: number;

  @ApiProperty({ description: 'Public key bytes encoded as Base64' })
  @IsString()
  @MinLength(16)
  @MaxLength(1024)
  publicKey!: string;

  @ApiPropertyOptional({ description: 'Signature over signed pre-key (Base64)' })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  signature?: string;

  @ApiPropertyOptional({ default: 'x25519' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  algorithm?: string;
}

export class UploadDeviceKeysDto {
  @ApiProperty({ type: [DevicePublicKeyItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DevicePublicKeyItemDto)
  keys!: DevicePublicKeyItemDto[];
}
