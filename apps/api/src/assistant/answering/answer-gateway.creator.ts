import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { LocalExtractiveGateway } from './local.gateway';
import { OpenAiCompatibleGateway } from './openai-compatible.gateway';
import type { AnswerGateway } from './types';

/**
 * GoF Factory Method：Creator 定义“如何生产 AnswerGateway”，
 * 由子类决定实例化本地抽取器还是 OpenAI-compatible 适配器。
 * 业务层只拿到统一接口，不出现 if (provider === ...) 的创建分支。
 */
export abstract class AnswerGatewayCreator {
  abstract createGateway(): AnswerGateway;
}

@Injectable()
export class LocalGatewayCreator extends AnswerGatewayCreator {
  constructor(private readonly local: LocalExtractiveGateway) {
    super();
  }

  createGateway(): AnswerGateway {
    return this.local;
  }
}

@Injectable()
export class LlmGatewayCreator extends AnswerGatewayCreator {
  constructor(private readonly config: AppConfigService) {
    super();
  }

  createGateway(): AnswerGateway {
    if (!this.config.llm.configured) {
      throw new Error('LLM_API_KEY is not configured');
    }
    return new OpenAiCompatibleGateway(this.config.llm);
  }
}
