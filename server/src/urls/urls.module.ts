import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClickEventEntity } from './click-event.entity';
import { RedirectCacheService } from './redirect-cache.service';
import { UrlEntity } from './url.entity';
import { RedirectController, UrlsController } from './urls.controller';
import { UrlsService } from './urls.service';

@Module({
  imports: [TypeOrmModule.forFeature([UrlEntity, ClickEventEntity])],
  controllers: [UrlsController, RedirectController],
  providers: [RedirectCacheService, UrlsService],
  exports: [UrlsService],
})
export class UrlsModule {}
