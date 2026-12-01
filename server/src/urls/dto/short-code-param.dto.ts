import { Matches } from 'class-validator';

/**
 * Validated route parameter containing a short code.
 */
export class ShortCodeParamDto {
  @Matches(/^[a-zA-Z0-9_-]{3,32}$/, {
    message: 'Invalid short code format',
  })
  code!: string;
}
