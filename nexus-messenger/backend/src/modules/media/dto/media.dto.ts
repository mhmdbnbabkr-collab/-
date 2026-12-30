import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, Min } from 'class-validator';

const ALLOWED_MIME_REGEX =
  /^(image\/(jpeg|png|webp)|video\/mp4|audio\/(mpeg|aac|mp4)|application\/(pdf|zip|vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet))|application\/octet-stream)$/i;

export class InitUploadDto {
  @IsOptional()
  @IsUUID()
  messageId?: string;

  @IsString()
  fileName!: string;

  @IsString()
  @Matches(ALLOWED_MIME_REGEX, { message: 'Unsupported MIME type' })
  mimeType!: string;

  @IsInt()
  @Min(1)
  sizeBytes!: number;

  @IsString()
  @Matches(/^[a-f0-9]{64}$/i, { message: 'sha256Hex must be a 64-char hex digest' })
  sha256Hex!: string;

  @IsInt()
  @Min(1)
  @Max(100000)
  totalChunks!: number;
}

export class CompleteUploadDto {
  @IsUUID()
  attachmentId!: string;

  @IsString()
  @Matches(/^[a-f0-9]{64}$/i)
  assembledSha256Hex!: string;
}
