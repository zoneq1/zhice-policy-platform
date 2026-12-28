package com.zhice.policy.system;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.zhice.policy.common.Times;
import com.zhice.policy.config.AppConfig;
import com.zhice.policy.core.AnswerCacheService;
import com.zhice.policy.core.RateLimiterService;
import com.zhice.policy.knowledge.KnowledgeEventBus;
import com.zhice.policy.search.SearchIndexService;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/")
public class SystemController {
  private final AppConfig config = AppConfig.getInstance();
  private final AnswerCacheService cache;
  private final RateLimiterService limiter;
  private final SearchIndexService search;
  private final KnowledgeEventBus events;
  private final ObjectMapper objectMapper;

  public SystemController(AnswerCacheService cache, RateLimiterService limiter, SearchIndexService search,
                          KnowledgeEventBus events, ObjectMapper objectMapper) {
    this.cache = cache;
    this.limiter = limiter;
    this.search = search;
    this.events = events;
    this.objectMapper = objectMapper;
  }

  @GetMapping("/health")
  public Map<String, Object> health() {
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("status", "ok");
    result.put("service", "zhice-api");
    result.put("time", Times.now());
    return result;
  }

  @GetMapping("/system/architecture")
  public Map<String, Object> architecture() {
    AppConfig.Llm llm = config.llm();
    Map<String, String> stack = new LinkedHashMap<>();
    stack.put("api", "Spring Boot 3.5.7 · Java 21 · MyBatis-Plus 3.5.19");
    stack.put("web", "React 19 · Vite 7 · React Router 7");
    stack.put("storage", "MySQL 8.0 · InnoDB · utf8mb4");
    stack.put("auth", "Spring Security · JWT · BCrypt");
    stack.put("ai", llm.configured()
        ? "OpenAI-compatible · " + llm.model()
        : "本地抽取式回答（未配置大模型密钥）");
    stack.put("runtime", "WebClient · Caffeine · Bucket4j");
    stack.put("docs", "springdoc-openapi · /v3/api-docs");
    stack.put("tests", "JUnit 5 · MockMvc · Mockito");

    Map<String, Object> runtime = new LinkedHashMap<>();
    runtime.put("configInstanceId", config.instanceId());
    runtime.put("nodeEnv", config.appEnv());
    runtime.put("llmConfigured", llm.configured());
    runtime.put("model", llm.configured() ? llm.model() : "local-extractive");
    runtime.put("cache", cache.stats());
    runtime.put("rateLimiter", limiter.describe());
    runtime.put("searchIndex", search.stats());
    runtime.put("events", events.describe());

    String evidenceCache = "当前配额 " + config.qa().rateLimitPerMinute() + " 次/分钟；缓存 "
        + cache.stats().get("entries") + " 条；已有 " + cache.stats().get("hits") + " 次命中、"
        + cache.stats().get("invalidations") + " 次失效。";
    String observerEvidence;
    try {
      observerEvidence = "当前订阅关系：" + objectMapper.writeValueAsString(events.describe().get("subscribers"));
    } catch (Exception ex) {
      observerEvidence = "当前订阅关系：" + events.describe().get("subscribers");
    }
    String prefix = "apps/server/src/main/java/com/zhice/policy/";

    List<Map<String, Object>> patterns = new ArrayList<>();
    patterns.add(pattern("composite", "组合 · Composite", "把制度看作一棵章节树",
        "制度和段落都需要统计字数、拼出纯文本、被检索，调用方不该到处判断“这是章还是段”。",
        "SectionNode 表示章节并持有子节点；TextBlock 是叶子。二者继承 SectionComponent，用同一种方式求文本和字数。",
        "制度保存时将 Markdown 编译为章节树；索引时再还原为树。",
        List.of(prefix + "domain/SectionComponent.java", prefix + "domain/SectionNode.java",
            prefix + "domain/TextBlock.java", prefix + "domain/SectionParser.java"),
        "章节字数会递归汇总子章节；文本块与章节容器都提供 getWordCount()。"));
    patterns.add(pattern("iterator", "迭代器 · Iterator", "不掀开树的内部，也能逐章阅读",
        "索引器需要逐章处理内容，但不应依赖 Composite 的 children 布局。",
        "DepthFirstSectionIterator 暴露 hasNext()/next()，内部用栈实现先序深度优先遍历。",
        "保存制度时生成 sections；SearchIndexService 重建倒排索引时仅通过迭代器读取章节。",
        List.of(prefix + "domain/DepthFirstSectionIterator.java", prefix + "search/SearchIndexService.java"),
        "章节顺序、父子路径与摘要由同一遍历结果产生，没有递归散落在业务代码中。"));
    patterns.add(pattern("factory-method", "工厂方法 · Factory Method", "同一套问答流程，可替换的生成器",
        "本地摘录回答与在线大模型回答的协议、延迟和错误模型不同，业务层不应堆积分支。",
        "AnswerGatewayCreator 声明 createGateway()；LocalGatewayCreator 返回本地抽取器，LlmGatewayCreator 返回 OpenAI-compatible 流式适配器。",
        "AssistantService 根据配置选择 Creator，仅面向 AnswerGateway 接口编程。",
        List.of(prefix + "assistant/answering/AnswerGatewayCreator.java",
            prefix + "assistant/answering/LocalGatewayCreator.java",
            prefix + "assistant/answering/LlmGatewayCreator.java",
            prefix + "assistant/answering/OpenAiCompatibleGateway.java"),
        "当前生成方式：" + (llm.configured() ? "大模型（" + llm.model() + "）" : "本地抽取式回答")
            + "。未配置 LLM_API_KEY 时不会产生外部请求。"));
    patterns.add(pattern("proxy", "代理 · Proxy", "横切策略，不必污染回答器",
        "限流、缓存、审计和降级不应该写进每个生成器，也不能让控制器重复实现。",
        "GuardedAnswerGatewayProxy 与真实 Gateway 实现同一接口，先检查配额与缓存，再转发调用并记录审计；在线模型失败时切换到本地回答。",
        "每次提问由代理包裹当前主生成器；流式事件中的 meta 会说明是否缓存或降级。",
        List.of(prefix + "assistant/answering/GuardedAnswerGatewayProxy.java",
            prefix + "assistant/AssistantService.java"),
        evidenceCache));
    patterns.add(pattern("observer", "观察者 · Observer", "制度变更后，各司其职",
        "发布或下架制度时，需要同步重建索引、清空缓存、生成通知并写审计；发布逻辑不应该知道这么多次要动作。",
        "KnowledgeEventBus 作为 Subject 广播 published / updated / unpublished / deleted 事件；四个 Observer 在初始化时订阅，独立处理副作用。",
        "制度状态写入数据库后发布事件；任一观察者失败不影响主流程，错误会被日志记录。",
        List.of(prefix + "knowledge/KnowledgeEventBus.java",
            prefix + "knowledge/observers/AuditObserver.java",
            prefix + "knowledge/observers/NotificationObserver.java",
            prefix + "knowledge/observers/CacheInvalidationObserver.java",
            prefix + "knowledge/observers/IndexSyncObserver.java"),
        observerEvidence));
    patterns.add(pattern("singleton", "单例 · Singleton", "一个进程，一份配置",
        "端口、数据库位置、模型密钥与缓存策略必须来自同一份配置，不能在不同模块各自读取环境变量。",
        "AppConfig 持有私有构造函数与静态 getInstance()，在首次访问时创建；Spring 的 AppBeans 也直接使用这个实例。",
        "数据库、JWT、检索、生成器与系统架构页共享同一配置对象。",
        List.of(prefix + "config/AppConfig.java", prefix + "config/AppBeans.java"),
        "当前配置实例标识：" + config.instanceId().substring(0, 8) + "…；数据库为 MySQL 8.0，运行环境 "
            + config.appEnv()));

    Map<String, Object> result = new LinkedHashMap<>();
    result.put("tagline", "让每一条制度回答，都有原文可循。");
    result.put("stack", stack);
    result.put("runtime", runtime);
    result.put("patterns", patterns);
    return result;
  }

  private static Map<String, Object> pattern(String id, String name, String tagline, String problem,
                                              String solution, String where, List<String> files,
                                              String evidence) {
    Map<String, Object> result = new LinkedHashMap<>();
    result.put("id", id);
    result.put("name", name);
    result.put("tagline", tagline);
    result.put("problem", problem);
    result.put("solution", solution);
    result.put("where", where);
    result.put("files", files);
    result.put("evidence", evidence);
    return result;
  }
}
