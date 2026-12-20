import { Module } from '@nestjs/common';
import { KnowledgeModule } from '../knowledge/knowledge.module';
import {
  LlmGatewayCreator,
  LocalGatewayCreator,
} from './answering/answer-gateway.creator';
import { LocalExtractiveGateway } from './answering/local.gateway';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

@Module({
  imports: [KnowledgeModule],
  controllers: [AssistantController],
  providers: [AssistantService, LocalExtractiveGateway, LocalGatewayCreator, LlmGatewayCreator],
  exports: [AssistantService, LocalExtractiveGateway],
})
export class AssistantModule {}
