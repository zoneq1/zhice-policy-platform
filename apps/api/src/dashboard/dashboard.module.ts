import { Module } from '@nestjs/common';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [KnowledgeModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
