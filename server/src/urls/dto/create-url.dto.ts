import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { IsSafePublicUrl } from '../url-validator.util';

/**
 * Request body for creating a short URL.
 */
export class CreateUrlDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsSafePublicUrl()
  @MaxLength(2048)
  originalUrl!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message: 'customAlias may only contain letters, numbers, hyphens, and underscores',
  })
  customAlias?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
