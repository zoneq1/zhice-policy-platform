import { Controller, Get } from '@nestjs/common';
import { AppConfigService } from '../config/app-config.service';
import { AnswerCacheService } from '../core/answer-cache.service';
import { RateLimiterService } from '../core/rate-limiter.service';
import { KnowledgeEventBus } from '../knowledge/knowledge-events';
import { SearchIndexService } from '../search/search-index.service';

@Controller()
export class SystemController {
  constructor(
    private readonly config: AppConfigService,
    private readonly cache: AnswerCacheService,
    private readonly limiter: RateLimiterService,
    private readonly search: SearchIndexService,
    private readonly events: KnowledgeEventBus,
  ) {}

  @Get('health')
  health() {
    return { status: 'ok', service: 'zhice-api', time: new Date().toISOString() };
  }

  @Get('system/architecture')
  architecture() {
    const llm = this.config.llm;
    return {
      tagline: '让每一条制度回答，都有原文可循。',
      stack: {
        api: 'NestJS 11 · TypeScript 5.9',
        web: 'React 19 · Vite 7 · React Router 7',
        storage: 'SQLite (node:sqlite) · WAL',
        auth: 'JWT · bcrypt',
        ai: llm.configured ? `OpenAI-compatible · ${llm.model}` : '本地抽取式回答（未配置大模型密钥）',
      },
      runtime: {
        configInstanceId: this.config.instanceId,
        nodeEnv: this.config.nodeEnv,
        llmConfigured: llm.configured,
        model: llm.configured ? llm.model : 'local-extractive',
        cache: this.cache.stats(),
        rateLimiter: this.limiter.describe(),
        searchIndex: this.search.stats(),
        events: this.events.describe(),
      },
      patterns: [
        {
          id: 'composite',
          name: '组合 · Composite',
          tagline: '把制度看作一棵章节树',
          problem: '制度和段落都需要统计字数、拼出纯文本、被检索，调用方不该到处判断“这是章还是段”。',
          solution: 'SectionNode 表示章节并持有子节点；TextBlock 是叶子。二者继承 SectionComponent，用同一种方式求文本和字数。',
          where: '制度保存时将 Markdown 编译为章节树；索引时再还原为树。',
          files: ['apps/api/src/knowledge/domain/section-composite.ts', 'apps/api/src/knowledge/domain/section-parser.ts'],
          evidence: '章节字数会递归汇总子章节；文本块与章节容器都提供 getWordCount()。',
        },
        {
          id: 'iterator',
          name: '迭代器 · Iterator',
          tagline: '不掀开树的内部，也能逐章阅读',
          problem: '索引器需要逐章处理内容，但不应依赖 Composite 的 children 布局。',
          solution: 'DepthFirstSectionIterator 暴露 hasNext()/next()，内部用栈实现先序深度优先遍历。',
          where: '保存制度时生成 sections；SearchIndexService 重建倒排索引时仅通过迭代器读取章节。',
          files: ['apps/api/src/knowledge/domain/section-iterator.ts', 'apps/api/src/search/search-index.service.ts'],
          evidence: '章节顺序、父子路径与摘要由同一遍历结果产生，没有递归散落在业务代码中。',
        },
        {
          id: 'factory-method',
          name: '工厂方法 · Factory Method',
          tagline: '同一套问答流程，可替换的生成器',
          problem: '本地摘录回答与在线大模型回答的协议、延迟和错误模型不同，业务层不应堆积分支。',
          solution: 'AnswerGatewayCreator 声明 createGateway()；LocalGatewayCreator 返回本地抽取器，LlmGatewayCreator 返回 OpenAI-compatible 流式适配器。',
          where: 'AssistantService 根据配置选择 Creator，仅面向 AnswerGateway 接口编程。',
          files: ['apps/api/src/assistant/answering/answer-gateway.creator.ts', 'apps/api/src/assistant/answering/openai-compatible.gateway.ts'],
          evidence: `当前生成方式：${llm.configured ? `大模型（${llm.model}）` : '本地抽取式回答'}。未配置 LLM_API_KEY 时不会产生外部请求。`,
        },
        {
          id: 'proxy',
          name: '代理 · Proxy',
          tagline: '横切策略，不必污染回答器',
          problem: '限流、缓存、审计和降级不应该写进每个生成器，也不能让控制器重复实现。',
          solution: 'GuardedAnswerGatewayProxy 与真实 Gateway 实现同一接口，先检查配额与缓存，再转发调用并记录审计；在线模型失败时切换到本地回答。',
          where: '每次提问由代理包裹当前主生成器；流式事件中的 meta 会说明是否缓存或降级。',
          files: ['apps/api/src/assistant/answering/guarded-answer-gateway.proxy.ts', 'apps/api/src/assistant/assistant.service.ts'],
          evidence: `当前配额 ${this.config.qa.rateLimitPerMinute} 次/分钟；缓存 ${this.cache.stats().entries} 条；已有 ${this.cache.stats().hits} 次命中、${this.cache.stats().invalidations} 次失效。`,
        },
        {
          id: 'observer',
          name: '观察者 · Observer',
          tagline: '制度变更后，各司其职',
          problem: '发布或下架制度时，需要同步重建索引、清空缓存、生成通知并写审计；发布逻辑不应该知道这么多次要动作。',
          solution: 'KnowledgeEventBus 作为 Subject 广播 published / updated / unpublished / deleted 事件；四个 Observer 在初始化时订阅，独立处理副作用。',
          where: '制度状态写入数据库后发布事件；任一观察者失败不影响主流程，错误会被日志记录。',
          files: ['apps/api/src/knowledge/knowledge-events.ts', 'apps/api/src/knowledge/observers/index-sync.observer.ts'],
          evidence: `当前订阅关系：${JSON.stringify(this.events.describe().subscribers)}。`,
        },
        {
          id: 'singleton',
          name: '单例 · Singleton',
          tagline: '一个进程，一份配置',
          problem: '端口、数据库位置、模型密钥与缓存策略必须来自同一份配置，不能在不同模块各自读取环境变量。',
          solution: 'AppConfigService 持有私有构造函数与静态 getInstance()，在首次访问时创建；Nest Provider 也直接使用这个实例。',
          where: '数据库、JWT、检索、生成器与系统架构页共享同一配置对象。',
          files: ['apps/api/src/config/app-config.service.ts', 'apps/api/src/core/core.module.ts'],
          evidence: `当前配置实例标识：${this.config.instanceId.slice(0, 8)}…；数据库为本地 SQLite，运行环境 ${this.config.nodeEnv}。`,
        },
      ],
    };
  }
}
