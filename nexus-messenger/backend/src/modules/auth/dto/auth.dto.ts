import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OtpChannel, OtpPurpose } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class DeviceInfoDto {
  @ApiProperty({ example: 'Pixel 8 Pro' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  deviceName!: string;

  @ApiPropertyOptional({ example: 'android', default: 'android' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  platform?: string;

  @ApiPropertyOptional({ example: 'android-keystore-fp-abc123' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceFingerprint?: string;

  @ApiPropertyOptional({ example: '0.2.0' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  appVersion?: string;

  @ApiPropertyOptional({ example: 'Android 15' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  osVersion?: string;

  @ApiPropertyOptional({
    description: 'Base64-encoded public identity key (NEVER send private keys)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  identityPublicKey?: string;
}

export class RegisterDto extends DeviceInfoDto {
  @ApiProperty({ example: 'ahmed_nexus' })
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message: 'username may only contain letters, numbers, dots, underscores, and hyphens',
  })
  username!: string;

  @ApiProperty({ example: 'Ahmed Hassan' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  displayName!: string;

  @ApiPropertyOptional({ example: 'ahmed@example.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(160)
  email?: string;

  @ApiPropertyOptional({ example: '+249912345678' })
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9]{7,15}$/, {
    message: 'phone must be a valid international phone number',
  })
  phone?: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;
}

export class LoginDto extends DeviceInfoDto {
  @ApiProperty({
    description: 'Username, email address, or phone number',
    example: 'ahmed_nexus',
  })
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  identifier!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  @MaxLength(256)
  refreshToken!: string;
}

export class RequestOtpDto {
  @ApiProperty({ enum: OtpChannel })
  @IsEnum(OtpChannel)
  channel!: OtpChannel;

  @ApiProperty({ example: 'ahmed@example.com' })
  @IsString()
  @MinLength(5)
  @MaxLength(160)
  target!: string;

  @ApiProperty({ enum: OtpPurpose })
  @IsEnum(OtpPurpose)
  purpose!: OtpPurpose;
}

export class VerifyOtpDto {
  @ApiProperty({ enum: OtpChannel })
  @IsEnum(OtpChannel)
  channel!: OtpChannel;

  @ApiProperty({ example: 'ahmed@example.com' })
  @IsString()
  @MinLength(5)
  @MaxLength(160)
  target!: string;

  @ApiProperty({ enum: OtpPurpose })
  @IsEnum(OtpPurpose)
  purpose!: OtpPurpose;

  @ApiProperty({ example: '482910' })
  @IsString()
  @Length(6, 6)
  @Matches(/^[0-9]{6}$/, { message: 'OTP code must be exactly 6 digits' })
  code!: string;
}
