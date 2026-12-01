import { IsBoolean } from 'class-validator';

/**
 * Request body for enabling or disabling a short URL.
 */
export class ToggleStatusDto {
  @IsBoolean()
  isActive!: boolean;
}
