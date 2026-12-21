import { Module } from '@nestjs/common';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import { SystemController } from './system.controller';

@Module({
  imports: [KnowledgeModule],
  controllers: [SystemController],
})
export class SystemModule {}
