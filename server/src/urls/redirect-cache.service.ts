import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, RedisClientType } from 'redis';

const CACHE_TTL_SECONDS = 60;

@Injectable()
export class RedirectCacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedirectCacheService.name);
  private readonly client: RedisClientType;

  constructor(configService: ConfigService) {
    this.client = createClient({
      url: configService.get<string>('REDIS_URL') || 'redis://localhost:6379',
      disableOfflineQueue: true,
      socket: {
        connectTimeout: 1_000,
        reconnectStrategy: (retries) => Math.min(retries * 100, 3_000),
      },
    });
    this.client.on('error', (error) => {
      this.logger.warn(
        `Redis cache error: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }

  onModuleInit(): void {
    void this.client.connect().catch((error: unknown) => {
      this.logger.warn(
        `Could not connect to Redis; redirects will use PostgreSQL: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    });
  }

  onModuleDestroy(): void {
    if (this.client.isOpen) {
      this.client.destroy();
    }
  }

  async get(shortCode: string): Promise<string | null> {
    if (!this.client.isReady) {
      return null;
    }

    try {
      return await this.client.get(this.key(shortCode));
    } catch (error) {
      this.logger.warn(
        `Could not read redirect cache for ${shortCode}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  async set(
    shortCode: string,
    originalUrl: string,
    expiresAt: Date | null,
  ): Promise<void> {
    if (!this.client.isReady) {
      return;
    }

    const ttl = expiresAt
      ? Math.min(
          CACHE_TTL_SECONDS,
          Math.floor((expiresAt.getTime() - Date.now()) / 1_000),
        )
      : CACHE_TTL_SECONDS;
    if (ttl <= 0) {
      return;
    }

    try {
      await this.client.set(this.key(shortCode), originalUrl, { EX: ttl });
    } catch (error) {
      this.logger.warn(
        `Could not write redirect cache for ${shortCode}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async invalidate(shortCode: string): Promise<void> {
    if (!this.client.isReady) {
      this.logger.warn(
        `Could not invalidate redirect cache for ${shortCode}; Redis is unavailable`,
      );
      return;
    }

    try {
      await this.client.del(this.key(shortCode));
    } catch (error) {
      this.logger.warn(
        `Could not invalidate redirect cache for ${shortCode}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private key(shortCode: string): string {
    return `redirect:${shortCode}`;
  }
}
