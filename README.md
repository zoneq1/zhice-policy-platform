# 知策 · 校园制度问答平台

> 好的制度不该只躺在文件里。它应该在学生提问的那一刻，被清楚地读懂。

**知策**是一个面向高校制度知识的可溯源智能问答平台：管理员把制度做成结构化知识，学生用自然语言提问；每条回答只引用已发布的制度章节，并可以一键回到原文核对。项目采用前后端分离架构，使用 6 个经典设计模式做主骨架，默认免 Key 运行（本地检索式回答），配置大模型 Key 后自动切换为在线生成，失败时回退到本地。

这是《软件设计与体系结构》的课程实践项目。前端使用 React，后端使用 Java 21 + Spring Boot，数据保存在 MySQL；接口、页面、种子数据、自动化测试和演示截图均已齐备。

![知策工作台](docs/screenshots/dashboard-desktop.png)

## 选题方向

校园里有大量“学生需要时找不到、找到了又不知道哪版有效”的制度文件（转专业、奖助学金、请假、宿舍、学术诚信等）。本项目将方向定为 **“制度知识库 + 有据可查的智能问答”**：

- 对学生：像问熟悉教务的老师一样提问，得到带章节、版本、原文跳转的答案。
- 对管理员：制度有草稿、发布、修订版本、下架、审计、通知的完整生命周期。
- 对课程：业务完整、边界清楚，能自然承载组合、迭代器、工厂方法、代理、观察者、单例六个模式，并且可以接入任意 OpenAI-compatible 大模型 API。

## 功能一览

| 模块 | 已实现功能 |
| --- | --- |
| 身份与权限 | 邮箱注册/登录、Spring Security + JWT、BCrypt 密码哈希、学生/管理员角色校验、登录回跳、演示账号一键填入 |
| 制度库 | 分类、关键词搜索、主题筛选、Markdown 正文、目录定位、版本历史、原文引用跳转 |
| 智能问答 | 流式回答、引用依据卡片、多轮会话列表、历史恢复、删除会话、有用/无用反馈及补充说明 |
| 知识运营 | 新建/编辑、保存草稿、保存并发布、修订说明、下架、重新发布、永久删除 |
| 可观测性 | 提问趋势、制度主题分布、满意度、运行指标、审计日志、站内通知 |
| 大模型接入 | DeepSeek / OpenAI-compatible Chat Completions、SSE 流式输出、超时、失败自动降级、精确回答缓存 |
| 课程展示 | `/architecture` 页面把六个模式、调用链、运行数据做成了可视化说明 |

### 界面截图

| 工作台 | 智能问答 |
| --- | --- |
| ![工作台](docs/screenshots/dashboard-desktop.png) | ![问答](docs/screenshots/assistant-desktop.png) |
| 制度库 | 设计模式 |
| ![制度库](docs/screenshots/library-desktop.png) | ![设计模式](docs/screenshots/architecture-desktop.png) |
| 管理端 | 移动端设计模式页 |
| ![管理端](docs/screenshots/admin-desktop.png) | <img src="docs/screenshots/architecture-mobile.png" width="190" alt="移动端设计模式页" /> |

更多截图见 `docs/screenshots/`。

## 技术栈

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 前端 | React 19 + TypeScript + Vite 7 + React Router 7 | 单页应用；`react-markdown` 渲染制度正文，Lucide 图标，原生 CSS 响应式布局 |
| 后端 | Java 21 + Spring Boot 3.5.7 + MyBatis-Plus 3.5.19 | 分层 Controller / Service / Mapper；Bean Validation、全局异常处理、Spring Security 过滤器链 |
| 数据库 | MySQL 8.0 + InnoDB + utf8mb4 | HikariCP 连接池；`schema.sql` 幂等建表；MyBatis-Plus 映射 |
| 认证 | Spring Security + JWT（jjwt 0.12.6）+ BCrypt | 无状态认证，`@AuthenticationPrincipal` 注入当前用户，`/admin/**`、`/audit-logs` 等路径按角色限制 |
| 流式协议 | REST + Server-Sent Events | 问答用 Spring MVC `StreamingResponseBody` 输出 `text/event-stream`；业务接口为 JSON |
| 大模型 | Spring `WebClient`（Reactor）+ OpenAI-compatible Chat Completions | 响应式读取 SSE；不绑定某一家 SDK，可用 DeepSeek，也可改 `LLM_BASE_URL` 接其他兼容服务 |
| 缓存与限流 | Caffeine + Bucket4j | 答案缓存有容量上限、TTL 与命中统计；每用户令牌桶按分钟补充并在并发下安全扣减 |
| 接口文档 | springdoc-openapi + Swagger UI | OpenAPI 3 JSON 与交互式接口页；除公开接口外需先获取 Bearer Token |
| 测试与工程 | JUnit 5 + MockMvc + Mockito + Maven Surefire；ESLint 9 + TypeScript strict + pnpm | 领域单元测试与控制器 HTTP 契约测试；前端独立 typecheck/lint/build；根脚本统一驱动两端 |

> 运行需要 **JDK 21、Maven 3.9+、Node.js 22+、pnpm 11、MySQL 8.0+**。本项目的验证环境为 Java 21、Maven 3.9.4、MySQL 8.0.34。

## 快速开始

### 1. 准备 MySQL

使用有建库/建用户权限的 MySQL 管理员连接执行：

```sql
CREATE DATABASE IF NOT EXISTS zhice
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS 'zhice'@'%' IDENTIFIED BY 'zhice_dev_2026';
GRANT ALL PRIVILEGES ON zhice.* TO 'zhice'@'%';
FLUSH PRIVILEGES;
```

这是 `application.yml` 中的本地演示默认值。正式环境请改用强密码，并通过 `DB_URL`、`DB_USERNAME`、`DB_PASSWORD` 环境变量覆盖。数据库需要提前存在；应用启动时由 `schema.sql` 自动建表并由种子器写入演示数据。

### 2. 安装依赖并启动

```powershell
pnpm install

# 后端（Java）http://127.0.0.1:3000/api
# 前端（Vite）http://127.0.0.1:5173
pnpm dev
```

打开 <http://127.0.0.1:5173>。前端把 `/api` 代理到 `http://127.0.0.1:3000`。也可以分开启动：`pnpm dev:server` / `pnpm dev:web`。

生产构建与本地预览：

```powershell
pnpm build
pnpm start:all
# 前端 http://127.0.0.1:4173, API http://127.0.0.1:3000
```

也可以直接运行后端 jar：`java -jar apps/server/target/zhice-policy-server-1.0.0.jar`。

### 演示账号

| 角色 | 邮箱 | 密码 |
| --- | --- | --- |
| 学生（校园成员） | `student@zhice.local` | `Student@2026` |
| 管理员 | `admin@zhice.local` | `Zhice@2026` |

登录页的「学生体验」「管理员」按钮会自动填入对应邮箱和密码。也可以自行注册一个普通成员账号。

### 演示数据与重置

- 5 个制度主题：学籍与学业、奖助与资助、校园生活、实验与实践、数字与学术。
- 9 篇已发布制度，均有章节结构和检索片段。
- 学生端初始 0 段对话、0 条提问；管理员初始审计只有种子发布记录。
- 种子数据位于 `apps/server/src/main/resources/seed-data.json`，由 `SeedRunner` 在演示库为空时导入。

重置演示数据：先停止 API，再删除并重建数据库，最后重启 API，应用会重新执行 `schema.sql` 与种子导入：

```powershell
mysql -h 127.0.0.1 -u zhice -pzhice_dev_2026 -e "DROP DATABASE zhice; CREATE DATABASE zhice CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
pnpm dev:server
```

> 该命令会清空库中的所有数据。需要保留的数据请先备份。若想关闭演示种子，可设置 `SEED_DEMO=false`（空库启动）。

## 接入大模型 API

不配置 Key 时，系统处于“本地知识引擎”模式：用倒排索引检索章节，再抽取原文句子组成回答并给出引用，**离线也能完整演示**。配置 Key 后，`/assistant` 右上角会变成在线模型标识。

Spring Boot 读取的是**环境变量**（不是自动读取 `.env` 文件）。在启动后端前，可在当前终端设置：

```powershell
$env:LLM_API_KEY = 'sk-your-key'
$env:LLM_BASE_URL = 'https://api.deepseek.com'
$env:LLM_MODEL = 'deepseek-chat'
pnpm dev:server
```

常用配置如下：

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `LLM_API_KEY` | 空 | 不设置即本地抽取模式；设置后在线调用，失败自动降级 |
| `LLM_BASE_URL` | `https://api.deepseek.com` | OpenAI-compatible 服务地址 |
| `LLM_MODEL` | `deepseek-chat` | 模型名 |
| `LLM_TIMEOUT_MS` | `45000` | 连接与读取超时 |
| `QA_TOP_K` | `4` | 检索返回的章节数 |
| `QA_CACHE_TTL_MS` | `600000` | 答案缓存 TTL（毫秒） |
| `QA_RATE_LIMIT_PER_MINUTE` | `20` | 每用户每分钟提问上限 |
| `QA_STREAM_DELAY_MS` | `14` | 本地流式输出的分片间隔（毫秒） |
| `JWT_SECRET` / `JWT_EXPIRES_IN` | 演示默认值 / `7d` | 生产环境必须替换密钥 |
| `PORT` / `APP_ORIGIN` | `3000` / 本机 5173、4173 | 端口与 CORS 允许的前端源 |

其他数据库变量（`DB_URL`、`DB_USERNAME`、`DB_PASSWORD`）、`SEED_DEMO`、`APP_ENV` 同样从环境变量读取。使用 IntelliJ / VS Code 运行时，请在其运行配置里设置这些环境变量。

任何支持 OpenAI Chat Completions 协议的服务都可以替换 `LLM_BASE_URL` / `LLM_MODEL`。调用链：

```text
用户提问 → 生成并保存会话 → 检索相关制度章节 → 标注 [1..n] 的上下文
        → 工厂方法选择本地/在线网关 → 代理添加限流、缓存、审计
        → SSE: start/meta/delta…/done → 写入引用与回答
```

- 在线模型走 `POST {LLM_BASE_URL}/chat/completions`，`stream: true`，`temperature: 0.2`，用 Spring `WebClient` 响应式读取 SSE 响应并逐段转发。
- 提示词明确要求“只能依据给出的制度片段回答，无法确认就说明没有找到依据，使用 `[编号]` 引用”，并附带近期对话与检索片段。
- 在线调用出错或返回空文本时，代理会清空已发出的片段，改用本地抽取回答，并向前端发送 `reset` 事件；回答仍可溯源。
- 答案缓存是 Caffeine 进程内精确缓存（最多 200 条，默认 TTL 10 分钟，`recordStats` 记录命中率）；发布/修订/下架/删除制度时由观察者自动清空。
- 提问限流是 Bucket4j 每用户令牌桶（默认容量 20、每分钟按 20 枚令牌补充）；单机课程部署够用。多实例部署时应换成 Redis 等共享存储。

## 设计模式总览（课程评分重点）

项目主骨架采用 6 个 GoF 模式，每个模式都有真实业务动机与独立文件，不是“为模式而模式”的空壳。以下 Java 包根为 `apps/server/src/main/java/com/zhice/policy/`。

| 模式 | 在项目中的角色 | 代码位置 |
| --- | --- | --- |
| 组合 Composite | 制度正文 → 章节树。`SectionNode`（树枝）包含子章节和 `TextBlock`（树叶），统一 `getPlainText()` / `getWordCount()` 接口，整体与局部一视同仁 | `domain/SectionComponent.java`、`domain/SectionNode.java`、`domain/TextBlock.java`、`domain/SectionParser.java` |
| 迭代器 Iterator | `DepthFirstSectionIterator` 暴露 `hasNext()/next()`，用显式栈实现先序深度优先遍历，索引器不接触内部 children 数组 | `domain/DepthFirstSectionIterator.java`、`search/SearchIndexService.java` |
| 工厂方法 Factory Method | `AnswerGatewayCreator` 定义 `createGateway()`；`LocalGatewayCreator` / `LlmGatewayCreator` 分别生产本地抽取网关和在线大模型网关 | `assistant/answering/AnswerGatewayCreator.java`、`LocalGatewayCreator.java`、`LlmGatewayCreator.java` |
| 代理 Proxy | `GuardedAnswerGatewayProxy` 与真实网关同接口，在外面叠加限流、缓存、审计、失败降级，业务层无感知 | `assistant/answering/GuardedAnswerGatewayProxy.java` |
| 观察者 Observer | `KnowledgeEventBus` 是主题；索引同步、缓存失效、通知、审计四个观察者订阅发布/修订/下架/删除事件 | `knowledge/KnowledgeEventBus.java`、`knowledge/observers/` |
| 单例 Singleton | `AppConfig` 私有构造 + 静态 `getInstance()`；Spring 的 `AppBeans` 也绑定到同一个进程实例 | `config/AppConfig.java`、`config/AppBeans.java` |

模式如何串成业务闭环：

1. **写制度**：管理员发布/修订后，`KnowledgeService` 通过 `KnowledgeEventBus` 广播事件；索引、缓存、通知、审计 4 个观察者自动响应（4 事件 × 4 订阅 = 16 个订阅）。
2. **查制度**：`SectionParser` 用组合结构保存章节；`SearchIndexService` 重建索引时用迭代器先序遍历章节，按“章节”而不是整篇文档检索。
3. **答问题**：检索返回带引用的章节命中；工厂方法按配置选网关，代理统一处理限流/缓存/审计/降级。
4. **看结果**：SSE 流式文本在页面上渲染成 Markdown，引用卡片带 `documentId + sectionTitle`，点击后可跳回 `library/:id?section=...` 对应章节。

更完整的选题、架构、模式协作者、数据模型、测试与评分自评见 **[docs/课程实践报告.md](docs/课程实践报告.md)**。

## 目录结构

```text
zhice-policy-platform/
├─ apps/
│  ├─ server/                    Java 21 + Spring Boot 后端（Maven）
│  │  ├─ src/main/java/com/zhice/policy/
│  │  │  ├─ auth/                JWT、注册登录、认证过滤器、当前用户
│  │  │  ├─ knowledge/           制度/分类/版本/发布；KnowledgeService、KnowledgeEventBus
│  │  │  │  └─ observers/        4 个 Observer
│  │  │  ├─ domain/              Composite / Iterator / SectionParser
│  │  │  ├─ search/              倒排索引、分词、IDF 排序
│  │  │  ├─ assistant/           会话、反馈、SSE、Factory Method、Proxy、LLM 网关
│  │  │  ├─ community/ dashboard/ system/   通知审计、工作台统计、架构自描述
│  │  │  ├─ config/ core/        单例配置、安全配置、缓存、限流、Bean 装配
│  │  │  ├─ entity/ mapper/      MyBatis-Plus 实体与 Mapper
│  │  │  └─ seed/                SeedRunner 与 seed-data.json 导入
│  │  ├─ src/main/resources/     application.yml、schema.sql、seed-data.json
│  │  └─ src/test/java/          JUnit 5 单元测试（章节模型、本地摘录、缓存、限流、代理）
│  └─ web/                       React SPA
│     └─ src/
│        ├─ pages/               13 个页面组件（登录、工作台、问答、制度、管理、审计…）
│        ├─ components/          AppShell、模态框、Markdown、反馈态
│        ├─ context/             AuthContext、ToastContext
│        └─ lib/                 API 客户端与类型
├─ docs/
│  ├─ 课程实践报告.md
│  ├─ screenshots/
│  └─ course/                    原始课程资料（PPT 提取文本、评分表）
└─ package.json                  pnpm workspace 根脚本（驱动 Maven 与前端）
```

## 常用脚本

```powershell
pnpm dev           # 同时启动 Spring Boot 与 Vite（需要 MySQL 已启动）
pnpm dev:server    # 只启动后端（mvn spring-boot:run）
pnpm dev:web       # 只启动 Vite（5173）
pnpm build         # Maven 打包 jar（跳过测试）+ 前端生产构建
pnpm start:all     # 预览构建后的后端 jar + 前端（4173）
pnpm test          # 后端 JUnit 单元测试（mvn test）
pnpm typecheck     # 前端严格 TypeScript 检查
pnpm lint          # 前端 ESLint 检查
```

也可以进入 `apps/server` 单独执行 `mvn clean test`、`mvn spring-boot:run` 或 `mvn -DskipTests package`。

### 自动化测试与验证

- 后端测试：`apps/server/src/test/java/com/zhice/policy/domain/SectionModelTest.java`（4 项：组合树统一接口、字数、纯段落、先序迭代器与越界保护）、`.../assistant/AnsweringCoreTest.java`（6 项：本地摘录与无依据拒答、Caffeine 缓存存活/清除、Bucket4j 令牌桶限流、代理缓存回放、主网关失败自动降级）和 `.../api/ApiContractMockMvcTest.java`（5 项 MockMvc HTTP 契约：登录 200、注册 201、字段校验 400、错误凭证 401、健康检查 200）。执行 `pnpm test`，当前结果 **15 个测试全部通过**。
- 前端检查：`pnpm typecheck`、`pnpm lint`、`pnpm build` 均通过。
- 接口验收：对真实启动的 Java API + MySQL 执行了 36 项 HTTP 验收（登录/注册、权限隔离、分类与制度 CRUD、草稿/发布/修订/下架、通知、审计、工作台、SSE、缓存、反馈），全部通过。
- 浏览器验收：使用真实浏览器检查学生登录、工作台、制度阅读、智能问答及引用跳转、管理员制度管理、移动端布局与关键页面截图。
- 在线大模型调用尚未用真实付费 Key 验证；本地抽取模式、SSE、缓存、限流与“主网关失败→本地降级”已由单元/接口验收覆盖。

## API 速览

全局前缀 `/api`。除健康检查与登录注册外，需要 `Authorization: Bearer <token>`。

交互式 API 文档：启动后端后打开 <http://127.0.0.1:3000/api/swagger-ui.html>；OpenAPI JSON 位于 `/api/v3/api-docs`。文档由 springdoc-openapi 生成，可直接查看请求模型与响应，并在 Swagger UI 中先登录、再填入 Bearer Token 调试受保护接口。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/health` | 健康检查 |
| POST | `/auth/login` `/auth/register` | 登录 / 注册，返回 `{ token, user }` |
| GET | `/auth/me` | 当前用户 |
| GET | `/categories` | 分类（所有人可读） |
| POST | `/categories` | 新建分类（管理员） |
| GET | `/documents?keyword=&categoryId=` | 已发布制度列表；管理员可看到草稿 |
| GET/POST/PATCH/DELETE | `/documents/:id` | 制度详情、新建、编辑、删除（写操作管理员） |
| POST | `/documents/:id/publish` `/unpublish` | 发布 / 下架 |
| GET | `/documents/:id/versions` `/versions/:version` | 版本列表 / 历史内容 |
| POST | `/assistant/ask` | 提问，SSE 流式响应 |
| GET | `/assistant/status` | 当前引擎模式、模型、限流/缓存配置 |
| GET/DELETE | `/assistant/conversations` `/conversations/:id` | 我的会话 |
| GET | `/assistant/conversations/:id` | 会话详情（消息与引用） |
| PATCH | `/assistant/messages/:id/feedback` | 有用/无用与补充说明 |
| GET | `/dashboard/overview` | 工作台统计（按当前用户） |
| GET | `/notifications` | 通知列表与未读数 |
| POST | `/notifications/:id/read` `/notifications/read-all` | 已读 |
| GET | `/audit-logs` | 审计日志（管理员） |
| GET | `/system/architecture` | 架构、模式、运行时自描述（管理员） |

SSE 事件格式为 `data: {"type":"..."}\n\n`。`start` 携带 `conversationId` 与 `citations`；`meta` 标明 `provider` 与 `cached/fallback`；`delta` 携带文本片段；`done` 携带落库后的消息；在线失败切换本地时先发 `reset` 再继续流。

## 工程约定与已知边界

- 类型与校验：后端 Java Bean Validation（`@Valid`）+ 统一异常处理器；前端 TypeScript strict。
- 安全：密码用 BCrypt 哈希；JWT 过期时间默认 7 天；Spring Security 无状态过滤器；普通成员访问管理员接口返回 403。
- 数据一致性：MyBatis-Plus 事务管理；发布/修订后事件在事务提交后触发索引、缓存、通知、审计。`document_sections` 只保存已构建章节数据，历史版本正文保存在 `document_versions`。
- 无外部 AI 依赖：MySQL 是唯一必需的外部服务；未配置 Key 时智能问答完全在本机运行。
- 已知边界：本地抽取式回答不会做同义改写，只保证“原文可核对”；向量检索、Rerank、多实例共享缓存、刷新令牌、附件上传属于可拓展方向。在线模型接口未在本环境做真实联网计费验收。
- 本项目面向课程演示，不建议直接用于生产；生产化需要更完整的密钥管理、数据库备份与权限审计策略。

## 参考与资料

- 课程原始资料与评审指标：`docs/course/`
- 项目实践报告（含模式协作者、测试记录与评分自评）：[docs/课程实践报告.md](docs/课程实践报告.md)
- 本 README 的“设计模式总览”对应评审表“设计模式的合理运用（40%）”项。
