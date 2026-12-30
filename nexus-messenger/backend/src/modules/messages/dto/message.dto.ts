import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MessageKind, ReceiptStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBase64,
  IsEnum,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const MAX_ENVELOPE_CIPHERTEXT_BYTES = 65_536; // 64 KiB inline limit

export class SendMessageDto {
  @ApiProperty({
    description: 'Client-generated UUID used for idempotent deduplication across transports',
  })
  @IsUUID()
  clientMessageId!: string;

  @ApiPropertyOptional({ enum: MessageKind, default: MessageKind.TEXT })
  @IsOptional()
  @IsEnum(MessageKind)
  kind?: MessageKind;

  @ApiProperty({
    description: 'Base64-encoded encrypted payload bytes (E2EE ciphertext only)',
  })
  @IsBase64()
  @MaxLength(120_000)
  ciphertextBase64!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  protocolVersion?: number;

  @ApiPropertyOptional({ description: 'Optional ID of a message in the same conversation to reply to' })
  @IsOptional()
  @IsUUID()
  replyToId?: string;
}

export class ListMessagesQueryDto {
  @ApiPropertyOptional({
    description: 'Fetch messages strictly after this sequenceNumber (reconnection catch-up sync)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  afterSequence?: number;

  @ApiPropertyOptional({
    description: 'Fetch history strictly before this sequenceNumber',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  beforeSequence?: number;

  @ApiPropertyOptional({ default: 50, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class MessageReceiptDto {
  @ApiProperty({ enum: ReceiptStatus })
  @IsEnum(ReceiptStatus)
  status!: ReceiptStatus;
}
