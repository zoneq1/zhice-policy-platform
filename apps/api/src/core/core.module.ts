import { Global, Module } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { DatabaseService } from '../database/database.service';
import { AnswerCacheService } from './answer-cache.service';
import { RateLimiterService } from './rate-limiter.service';

@Global()
@Module({
  providers: [
    { provide: AppConfigService, useFactory: () => AppConfigService.getInstance() },
    DatabaseService,
    AnswerCacheService,
    RateLimiterService,
  ],
  exports: [AppConfigService, DatabaseService, AnswerCacheService, RateLimiterService],
})
export class CoreModule {}
