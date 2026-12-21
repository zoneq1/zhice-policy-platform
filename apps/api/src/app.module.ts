import { Module } from '@nestjs/common';
import { AssistantModule } from './assistant/assistant.module';
import { AuthModule } from './auth/auth.module';
import { CommunityModule } from './community/community.module';
import { CoreModule } from './core/core.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { KnowledgeModule } from './knowledge/knowledge.module';
import { SeedModule } from './seed/seed.module';
import { SystemModule } from './system/system.module';

@Module({
  imports: [
    CoreModule,
    AuthModule,
    KnowledgeModule,
    AssistantModule,
    DashboardModule,
    CommunityModule,
    SystemModule,
    SeedModule,
  ],
})
export class AppModule {}
