import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CreateUrlDto } from './dto/create-url.dto';
import { ListUrlsQueryDto } from './dto/list-urls-query.dto';
import { ShortCodeParamDto } from './dto/short-code-param.dto';
import { ToggleStatusDto } from './dto/toggle-status.dto';
import { UrlsService } from './urls.service';

@Controller('api/v1/urls')
export class UrlsController {
  constructor(private readonly urlsService: UrlsService) {}

  /** Creates a short URL. */
  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateUrlDto) {
    return this.urlsService.create(dto);
  }

  /** Lists short URLs with pagination and optional search. */
  @Get()
  findAll(@Query() query: ListUrlsQueryDto) {
    return this.urlsService.findAll(query.page, query.limit, query.search);
  }

  /** Retrieves one short URL by code. */
  @Get(':code')
  findOne(@Param() params: ShortCodeParamDto) {
    return this.urlsService.findByCode(params.code);
  }

  /** Retrieves redirect analytics for a short URL. */
  @Get(':code/analytics')
  analytics(@Param() params: ShortCodeParamDto) {
    return this.urlsService.getAnalytics(params.code);
  }

  /** Enables or disables redirect handling for a short URL. */
  @Patch(':code/status')
  toggleStatus(
    @Param() params: ShortCodeParamDto,
    @Body() dto: ToggleStatusDto,
  ) {
    return this.urlsService.toggleActive(params.code, dto.isActive);
  }

  @Delete(':code')
  remove(@Param() params: ShortCodeParamDto) {
    return this.urlsService.remove(params.code);
  }
}

@Controller()
export class RedirectController {
  constructor(private readonly urlsService: UrlsService) {}

  /** Checks application and database availability. */
  @Get('health')
  @SkipThrottle()
  health() {
    return this.urlsService.checkHealth();
  }

  /**
   * Resolves a short code, records the click, and redirects to the destination.
   * @param params Route parameters containing the short code.
   * @param req Incoming request metadata.
   * @param res Express response used for the redirect.
   * @returns A 302 redirect response.
   */
  @Get(':code')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async redirect(
    @Param() params: ShortCodeParamDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const forwardedFor = req.headers['x-forwarded-for'];
    const ipAddress =
      (Array.isArray(forwardedFor)
        ? forwardedFor[0]
        : forwardedFor?.split(',')[0]?.trim()) ||
      req.ip ||
      'unknown';

    const targetUrl = await this.urlsService.resolveAndTrack(params.code, {
      userAgent: req.headers['user-agent'] || 'unknown',
      referrer: (req.headers['referer'] as string) || null,
      ipAddress,
    });

    res.setHeader('Cache-Control', 'no-store');
    return res.redirect(HttpStatus.FOUND, targetUrl);
  }
}
