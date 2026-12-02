import {
  BadRequestException,
  ConflictException,
  GoneException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ClickEventEntity } from './click-event.entity';
import { RedirectCacheService } from './redirect-cache.service';
import { UrlEntity } from './url.entity';
import { UrlsService } from './urls.service';

describe('UrlsService', () => {
  let service: UrlsService;
  const mockUrlRepo = {
    findOne: jest.fn(),
    create: jest.fn((data) => data),
    save: jest.fn(async (data) => ({
      id: 'uuid-1',
      clickCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...data,
    })),
    delete: jest.fn(),
    increment: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const mockClickRepo = {
    create: jest.fn((data) => data),
    save: jest.fn(),
    find: jest.fn(),
    delete: jest.fn(),
  };

  const mockRedirectCache = {
    get: jest.fn(),
    set: jest.fn(),
    invalidate: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockRedirectCache.get.mockResolvedValue(null);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UrlsService,
        { provide: getRepositoryToken(UrlEntity), useValue: mockUrlRepo },
        { provide: getRepositoryToken(ClickEventEntity), useValue: mockClickRepo },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => {
              if (key === 'BASE_URL') return 'http://localhost:3001';
              return undefined;
            },
          },
        },
        {
          provide: DataSource,
          useValue: {
            transaction: jest.fn(),
            query: jest.fn(),
          },
        },
        { provide: RedirectCacheService, useValue: mockRedirectCache },
      ],
    }).compile();

    service = module.get<UrlsService>(UrlsService);
  });

  it('creates a short url with custom alias', async () => {
    mockUrlRepo.findOne.mockResolvedValue(null);

    const res = await service.create({
      originalUrl: 'https://example.com/docs',
      customAlias: 'my-docs',
      title: 'Example Docs',
    });

    expect(res.shortCode).toBe('my-docs');
    expect(res.shortUrl).toBe('http://localhost:3001/my-docs');
    expect(res.originalUrl).toBe('https://example.com/docs');
  });

  it('rejects duplicate custom alias', async () => {
    mockUrlRepo.findOne.mockResolvedValue({ id: 'existing', shortCode: 'taken' });

    await expect(
      service.create({
        originalUrl: 'https://example.com',
        customAlias: 'taken',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects reserved alias', async () => {
    await expect(
      service.create({
        originalUrl: 'https://example.com',
        customAlias: 'health',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws GoneException when resolving inactive or expired url', async () => {
    mockUrlRepo.findOne.mockResolvedValue({
      shortCode: 'old',
      originalUrl: 'https://example.com',
      isActive: false,
      expiresAt: null,
    });

    await expect(
      service.resolveAndTrack('old', {
        userAgent: 'jest',
        referrer: null,
        ipAddress: '127.0.0.1',
      }),
    ).rejects.toThrow(GoneException);
  });

  it('throws NotFoundException for unknown short code', async () => {
    mockUrlRepo.findOne.mockResolvedValue(null);
    await expect(service.findByCode('missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('resolves cached destinations without querying PostgreSQL', async () => {
    mockRedirectCache.get.mockResolvedValue('https://example.com/cached');

    await expect(
      service.resolveAndTrack('cached', {
        userAgent: 'jest',
        referrer: null,
        ipAddress: '127.0.0.1',
      }),
    ).resolves.toBe('https://example.com/cached');

    expect(mockUrlRepo.findOne).not.toHaveBeenCalled();
  });

  it('invalidates cached destinations when a URL is deactivated', async () => {
    mockUrlRepo.findOne.mockResolvedValue({
      shortCode: 'old',
      originalUrl: 'https://example.com',
      isActive: true,
      expiresAt: null,
    });

    await service.toggleActive('old', false);

    expect(mockRedirectCache.invalidate).toHaveBeenCalledWith('old');
  });
});
