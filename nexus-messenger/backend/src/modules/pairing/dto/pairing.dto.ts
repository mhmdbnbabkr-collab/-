import { IsEnum, IsObject, IsOptional, IsString, IsUUID } from 'class-validator';

export enum PairingPurposeDto {
  CONTACT_ADD = 'CONTACT_ADD',
  DEVICE_LINK = 'DEVICE_LINK',
  GROUP_INVITE = 'GROUP_INVITE',
  LOCAL_PAIRING = 'LOCAL_PAIRING',
}

export class CreatePairingSessionDto {
  @IsUUID()
  deviceId!: string;

  @IsEnum(PairingPurposeDto)
  purpose!: PairingPurposeDto;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export class ConfirmPairingSessionDto {
  @IsUUID()
  sessionId!: string;

  @IsString()
  nonce!: string;

  @IsUUID()
  targetDeviceId!: string;
}
