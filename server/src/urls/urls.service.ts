import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHmac } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { ClickEventEntity } from './click-event.entity';
import { CreateUrlDto } from './dto/create-url.dto';
import { RedirectCacheService } from './redirect-cache.service';
import { generateShortCode, isReservedCode } from './short-code.util';
import { UrlEntity } from './url.entity';
import { validateSafePublicUrl } from './url-validator.util';

export interface UrlResponse {
  id: string;
  shortCode: string;
  shortUrl: string;
  originalUrl: string;
  title: string | null;
  isActive: boolean;
  clickCount: number;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Aggregate analytics for a short URL.
 */
export interface UrlAnalyticsResponse {
  shortCode: string;
  totalClicks: number;
  uniqueVisitors: number;
  clicksByDay: Array<{ date: string; clicks: number }>;
  topReferrers: Array<{ referrer: string; clicks: number }>;
  recentClicks: Array<{
    clickedAt: Date;
    referrer: string | null;
    userAgent: string;
  }>;
}

@Injectable()
/**
 * Application service for URL lifecycle, redirects, and analytics.
 */
export class UrlsService {
  private readonly logger = new Logger(UrlsService.name);
  private readonly baseUrl: string;
  private readonly ipHashSalt: string;

  constructor(
    @InjectRepository(UrlEntity)
    private readonly urlRepository: Repository<UrlEntity>,
    @InjectRepository(ClickEventEntity)
    private readonly clickRepository: Repository<ClickEventEntity>,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
    private readonly redirectCache: RedirectCacheService,
  ) {
    this.baseUrl = (
      this.configService.get<string>('BASE_URL') || 'http://localhost:3001'
    ).replace(/\/$/, '');
    this.ipHashSalt =
      this.configService.get<string>('IP_HASH_SALT') ||
      'dev-only-ip-hash-salt-change-in-prod';
  }

  private toResponse(entity: UrlEntity): UrlResponse {
    return {
      id: entity.id,
      shortCode: entity.shortCode,
      shortUrl: `${this.baseUrl}/${entity.shortCode}`,
      originalUrl: entity.originalUrl,
      title: entity.title,
      isActive: entity.isActive,
      clickCount: entity.clickCount ?? 0,
      expiresAt: entity.expiresAt,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    };
  }

  /**
   * Checks whether the API process and database are reachable.
   * @returns A health status for the service and PostgreSQL.
   * @throws ServiceUnavailableException if the database cannot be queried.
   */
  async checkHealth(): Promise<{ status: string; service: string; database: string }> {
    try {
      await this.dataSource.query('SELECT 1');
      return { status: 'ok', service: 'url-service', database: 'postgres' };
    } catch (err) {
      this.logger.error(
        `Database health check failed: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw new ServiceUnavailableException('Database connection is unhealthy');
    }
  }

  /**
   * Creates and stores a short URL.
   * @param dto Validated URL creation input.
   * @returns The newly created URL resource.
   * @throws BadRequestException if the destination or expiration is invalid.
   * @throws ConflictException if a custom alias is already in use or allocation fails.
   */
  async create(dto: CreateUrlDto): Promise<UrlResponse> {
    const urlCheck = validateSafePublicUrl(dto.originalUrl, this.baseUrl);
    if (!urlCheck.valid) {
      throw new BadRequestException(urlCheck.reason);
    }

    let expiresAt: Date | null = null;
    if (dto.expiresAt) {
      expiresAt = new Date(dto.expiresAt);
      if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
        throw new BadRequestException('expiresAt must be a valid future date');
      }
    }

    let shortCode: string;
    if (dto.customAlias) {
      if (isReservedCode(dto.customAlias)) {
        throw new BadRequestException('This alias is reserved');
      }
      const existing = await this.urlRepository.findOne({
        where: { shortCode: dto.customAlias },
        select: ['id'],
      });
      if (existing) {
        throw new ConflictException('Custom alias is already in use');
      }
      shortCode = dto.customAlias;
    } else {
      shortCode = await this.allocateUniqueCode();
    }

    const entity = this.urlRepository.create({
      shortCode,
      originalUrl: urlCheck.parsed.toString(),
      title: dto.title?.trim() || null,
      isActive: true,
      clickCount: 0,
      expiresAt,
    });

    const saved = await this.urlRepository.save(entity);
    await this.redirectCache.invalidate(saved.shortCode);
    return this.toResponse(saved);
  }

  private async allocateUniqueCode(maxAttempts = 5): Promise<string> {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const candidate = generateShortCode(7);
      const exists = await this.urlRepository.findOne({
        where: { shortCode: candidate },
        select: ['id'],
      });
      if (!exists) {
        return candidate;
      }
    }
    throw new ConflictException('Could not allocate unique short code');
  }

  /**
   * Lists short URLs using server-side pagination and search.
   * @param page One-based page number.
   * @param limit Maximum number of URLs per page.
   * @param search Optional code, destination, or title term.
   * @returns Paginated URL resources and result metadata.
   */
  async findAll(
    page = 1,
    limit = 20,
    search?: string,
  ): Promise<{ items: UrlResponse[]; total: number; page: number; limit: number }> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));

    const qb = this.urlRepository
      .createQueryBuilder('url')
      .orderBy('url.createdAt', 'DESC')
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit);

    if (search && search.trim()) {
      const term = `%${search.trim().toLowerCase()}%`;
      qb.where(
        "LOWER(url.shortCode) LIKE :term OR LOWER(url.originalUrl) LIKE :term OR LOWER(COALESCE(url.title, '')) LIKE :term",
        { term },
      );
    }

    const [entities, total] = await qb.getManyAndCount();
    return {
      items: entities.map((e) => this.toResponse(e)),
      total,
      page: safePage,
      limit: safeLimit,
    };
  }

  /**
   * Finds a short URL by its code.
   * @param shortCode Unique short code.
   * @returns The matching URL resource.
   * @throws NotFoundException if no URL matches the code.
   */
  async findByCode(shortCode: string): Promise<UrlResponse> {
    const entity = await this.urlRepository.findOne({ where: { shortCode } });
    if (!entity) {
      throw new NotFoundException(`Short URL '${shortCode}' not found`);
    }
    return this.toResponse(entity);
  }

  /**
   * Changes the active state of a short URL.
   * @param shortCode Unique short code.
   * @param isActive Whether redirects are enabled.
   * @returns The updated URL resource.
   */
  async toggleActive(shortCode: string, isActive: boolean): Promise<UrlResponse> {
    const entity = await this.urlRepository.findOne({ where: { shortCode } });
    if (!entity) {
      throw new NotFoundException(`Short URL '${shortCode}' not found`);
    }
    entity.isActive = isActive;
    const saved = await this.urlRepository.save(entity);
    await this.redirectCache.invalidate(shortCode);
    return this.toResponse(saved);
  }

  /**
   * Deletes a URL and all of its click events.
   * @param shortCode Unique short code.
   * @returns Deletion confirmation.
   * @throws NotFoundException if no URL matches the code.
   */
  async remove(shortCode: string): Promise<{ deleted: true; shortCode: string }> {
    const result = await this.dataSource.transaction(async (manager) => {
      const result = await manager.delete(UrlEntity, { shortCode });
      if (!result.affected) {
        throw new NotFoundException(`Short URL '${shortCode}' not found`);
      }
      await manager.delete(ClickEventEntity, { shortCode });
      return { deleted: true as const, shortCode };
    });
    await this.redirectCache.invalidate(shortCode);
    return result;
  }

  /**
   * Resolves an active short URL and schedules click-event tracking.
   * @param shortCode Unique short code.
   * @param meta Redirect request metadata.
   * @returns The original destination URL.
   * @throws NotFoundException if no URL matches the code.
   * @throws GoneException if the URL is inactive, expired, or unsafe.
   */
  async resolveAndTrack(
    shortCode: string,
    meta: { userAgent: string; referrer: string | null; ipAddress: string },
  ): Promise<string> {
    const cachedUrl = await this.redirectCache.get(shortCode);
    if (cachedUrl) {
      void this.recordClick(shortCode, meta);
      return cachedUrl;
    }

    const entity = await this.urlRepository.findOne({
      where: { shortCode },
      select: ['shortCode', 'originalUrl', 'isActive', 'expiresAt'],
    });
    if (!entity) {
      throw new NotFoundException(`Short URL '${shortCode}' not found`);
    }
    if (!entity.isActive) {
      throw new GoneException('This short URL has been deactivated');
    }
    if (entity.expiresAt && entity.expiresAt <= new Date()) {
      throw new GoneException('This short URL has expired');
    }

    // Re-validate stored URL before redirecting as defense in depth
    const urlCheck = validateSafePublicUrl(entity.originalUrl, this.baseUrl);
    if (!urlCheck.valid) {
      throw new GoneException('This short URL points to an unsafe destination');
    }

    void this.redirectCache.set(
      shortCode,
      entity.originalUrl,
      entity.expiresAt,
    );

    // Record click asynchronously so redirect latency stays minimal
    void this.recordClick(entity.shortCode, meta);

    return entity.originalUrl;
  }

  /**
   * Builds aggregate analytics for a short URL.
   * @param shortCode Unique short code.
   * @returns Total, unique, daily, referrer, and recent-click analytics.
   * @throws NotFoundException if no URL matches the code.
   */
  async getAnalytics(shortCode: string): Promise<UrlAnalyticsResponse> {
    const entity = await this.urlRepository.findOne({ where: { shortCode } });
    if (!entity) {
      throw new NotFoundException(`Short URL '${shortCode}' not found`);
    }

    const events = await this.clickRepository.find({
      where: { shortCode },
      order: { clickedAt: 'DESC' },
      take: 1000,
    });

    const uniqueIps = new Set(events.map((e) => e.ipHash));
    const dayCounts = new Map<string, number>();
    const referrerCounts = new Map<string, number>();

    for (const ev of events) {
      const day = ev.clickedAt.toISOString().slice(0, 10);
      dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1);

      const ref = ev.referrer || 'Direct';
      referrerCounts.set(ref, (referrerCounts.get(ref) ?? 0) + 1);
    }

    const clicksByDay = Array.from(dayCounts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, clicks]) => ({ date, clicks }));

    const topReferrers = Array.from(referrerCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([referrer, clicks]) => ({ referrer, clicks }));

    return {
      shortCode,
      totalClicks: entity.clickCount,
      uniqueVisitors: uniqueIps.size,
      clicksByDay,
      topReferrers,
      recentClicks: events.slice(0, 20).map((e) => ({
        clickedAt: e.clickedAt,
        referrer: e.referrer,
        userAgent: e.userAgent,
      })),
    };
  }

  private async recordClick(
    shortCode: string,
    meta: { userAgent: string; referrer: string | null; ipAddress: string },
  ): Promise<void> {
    try {
      const ipHash = createHmac('sha256', this.ipHashSalt)
        .update(meta.ipAddress)
        .digest('hex')
        .slice(0, 16);

      await this.urlRepository.increment({ shortCode }, 'clickCount', 1);
      const click = this.clickRepository.create({
        shortCode,
        ipHash,
        userAgent: meta.userAgent.slice(0, 512),
        referrer: meta.referrer ? meta.referrer.slice(0, 1024) : null,
      });
      await this.clickRepository.save(click);
    } catch (err) {
      this.logger.warn(
        `Failed to record click for ${shortCode}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
}
