import { Module } from '@nestjs/common';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { SeedService } from './seed.service';

@Module({
  imports: [KnowledgeModule],
  providers: [SeedService],
})
export class SeedModule {}
