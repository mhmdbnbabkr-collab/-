import { IsArray, IsBoolean, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';

export enum CallTypeDto {
  VOICE = 'VOICE',
  VIDEO = 'VIDEO',
  GROUP_VOICE = 'GROUP_VOICE',
  GROUP_VIDEO = 'GROUP_VIDEO',
}

export class InitiateCallDto {
  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @IsEnum(CallTypeDto)
  callType!: CallTypeDto;

  @IsArray()
  @IsUUID('4', { each: true })
  calleeUserIds!: string[];
}

export class CallSignalDto {
  @IsUUID()
  callId!: string;

  @IsUUID()
  targetUserId!: string;

  @IsString()
  signalType!: 'offer' | 'answer' | 'ice-candidate';

  payload!: Record<string, unknown>;
}

export class UpdateCallMediaStateDto {
  @IsBoolean()
  muted!: boolean;

  @IsBoolean()
  cameraOn!: boolean;
}
