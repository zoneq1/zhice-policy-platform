# 知策 · 校园制度问答平台

> 好的制度不该只躺在文件里。它应该在学生提问的那一刻，被清楚地读懂。

**知策**是一个面向高校制度知识的可溯源智能问答平台：管理员把制度做成结构化知识，学生用自然语言提问；每条回答只引用已发布的制度章节，并可以一键回到原文核对。项目采用前后端分离架构，使用 6 个经典设计模式做主骨架，默认免 Key 运行（本地检索式回答），配置大模型 Key 后自动切换为在线生成，失败时回退到本地。

这是《软件设计与体系结构》的课程实践项目。接口、页面、种子数据、自动化测试和演示脚本均已齐备。

![知策工作台](docs/screenshots/dashboard-desktop.png)

## 选题方向

校园里有大量“学生需要时找不到、找到了又不知道哪版有效”的制度文件（转专业、奖助学金、请假、宿舍、学术诚信等）。本项目将方向定为 **“制度知识库 + 有据可查的智能问答”**：

- 对学生：像问熟悉教务的老师一样提问，得到带章节、版本、原文跳转的答案。
- 对管理员：制度有草稿、发布、修订版本、下架、审计、通知的完整生命周期。
- 对课程：业务完整、边界清楚，能自然承载组合、迭代器、工厂方法、代理、观察者、单例六个模式，并且可以接入任意 OpenAI-compatible 大模型 API。

## 功能一览

| 模块 | 已实现功能 |
| --- | --- |
| 身份与权限 | 邮箱注册/登录、JWT、学生/管理员角色守卫、登录回跳、演示账号一键填入 |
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
| 前端 | React 19 + TypeScript + Vite 7 + React Router 7 | 单页应用，`react-markdown` 渲染制度正文，Lucide 图标，原生 CSS 响应式布局 |
| 后端 | NestJS 11 + TypeScript | 模块化、依赖注入、DTO 校验、JWT 守卫、角色守卫、统一异常处理 |
| 协议 | REST + Server-Sent Events | 普通业务用 JSON；提问用 `text/event-stream` 流式返回 |
| 数据 | Node.js 内置 `node:sqlite` + SQLite | 单文件数据库、WAL、外键；无需原生编译或额外数据库进程 |
| 智能层 | 本地抽取式问答 / OpenAI-compatible 大模型 | 统一 `AnswerGateway` 接口，可切换、可降级，默认不需要 API Key |
| 测试与工程 | Vitest + Supertest、ESLint 9、TypeScript strict、pnpm workspace | 单元测试 + 真实 Nest 容器端到端测试；前后端独立 typecheck/build |

> 需要 **Node.js 24+**（使用内置 `node:sqlite` 与 `node:test` 风格的现代 API），以及 pnpm 11。

## 快速开始

```powershell
# 1. 安装依赖（仓库使用 hoisted node linker，首次安装请使用 pnpm）
pnpm install

# 2. 可选：复制环境变量示例，按需填写大模型 Key
Copy-Item apps/api/.env.example apps/api/.env

# 3. 开发模式：NestJS 3000 + Vite 5173
pnpm dev
```

打开 <http://127.0.0.1:5173>。前端把 `/api` 代理到 `http://127.0.0.1:3000`。

生产构建与本地预览：

```powershell
pnpm build
pnpm start:all
# 前端 http://127.0.0.1:4173, API http://127.0.0.1:3000
```

首次启动会自动建表并写入演示数据；数据库文件位于 `apps/api/data/zhice.db`。

### 演示账号

| 角色 | 邮箱 | 密码 |
| --- | --- | --- |
| 学生（校园成员） | `student@zhice.local` | `Student@2026` |
| 管理员 | `admin@zhice.local` | `Zhice@2026` |

登录页的「学生体验」「管理员」按钮会自动填入对应邮箱和密码。也可以自行注册一个普通成员账号。

### 演示数据

- 5 个制度主题：学籍与学业、奖助与资助、校园生活、实验与实践、数字与学术。
- 9 篇已发布制度，均有章节结构和检索片段。
- 学生端初始 0 段对话、0 条提问；管理员初始审计只有种子发布记录。
- 重置演示数据：停止 API，删除 `apps/api/data/zhice.db*` 三个文件，再启动 API 即可重新种子化。

## 接入大模型 API

不配置 Key 时，系统处于“本地知识引擎”模式：用倒排索引检索章节，再抽取原文句子组成回答并给出引用，**离线也能完整演示**。配置 Key 后，`/assistant` 右上角会变成在线模型标识。

编辑 `apps/api/.env`：

```dotenv
LLM_API_KEY=sk-your-key
LLM_BASE_URL=https://api.deepseek.com
LLM_MODEL=deepseek-chat
LLM_TIMEOUT_MS=45000

# 可选：检索返回章节数、缓存 TTL、每人每分钟提问上限、流式打字延迟
QA_TOP_K=4
QA_CACHE_TTL_MS=600000
QA_RATE_LIMIT_PER_MINUTE=20
QA_STREAM_DELAY_MS=14
```

重启 API 后生效。任何支持 OpenAI Chat Completions 协议的服务都可以把 `LLM_BASE_URL` / `LLM_MODEL` 换成对应值。

调用链：

```
用户提问 → 生成并保存会话 → 检索相关制度章节 → 标注 [1..n] 的上下文
        → 工厂方法选择本地/在线网关 → 代理添加限流、缓存、审计
        → SSE: start/meta/delta…/done → 写入引用与回答
```

- 在线模型走 `POST {LLM_BASE_URL}/chat/completions`，`stream: true`，`temperature: 0.2`。
- 提示词明确要求“只能依据给出的制度片段回答，无法确认就说明没有找到依据，使用 `[编号]` 引用”，并附带近期对话与检索片段。
- 在线调用出错或返回空文本时，代理会清空已发出的片段，改用本地抽取回答，并向前端发送 `reset` 事件；回答仍可溯源。
- 答案缓存是进程内精确缓存，发布/修订/下架/删除制度时由观察者自动清空。
- 提问限流是进程内每用户滑动窗口；单机课程部署够用。多实例部署时应换成 Redis 等共享存储。

## 设计模式总览（课程评分重点）

项目主骨架采用 6 个 GoF 模式，每个模式都有真实业务动机与独立文件，不是“为模式而模式”的空壳。

| 模式 | 在项目中的角色 | 代码位置 |
| --- | --- | --- |
| 组合 Composite | 制度正文 → 章节树。`SectionNode`（树枝）包含子章节和 `TextBlock`（树叶），统一 `getPlainText()` / `getWordCount()` 接口，整体与局部一视同仁 | `apps/api/src/knowledge/domain/section-composite.ts` |
| 迭代器 Iterator | `DepthFirstSectionIterator` 用 `hasNext()/next()` 先序遍历章节树，索引器不接触内部 children 数组 | `apps/api/src/knowledge/domain/section-iterator.ts` |
| 工厂方法 Factory Method | `AnswerGatewayCreator` 定义创建入口，`LocalGatewayCreator` / `LlmGatewayCreator` 分别生产本地抽取网关和在线大模型网关 | `apps/api/src/assistant/answering/answer-gateway.creator.ts` |
| 代理 Proxy | `GuardedAnswerGatewayProxy` 与真实网关同接口，在外面叠加限流、缓存、审计、失败降级，业务层无感知 | `apps/api/src/assistant/answering/guarded-answer-gateway.proxy.ts` |
| 观察者 Observer | `KnowledgeEventBus` 是主题；索引同步、缓存失效、通知、审计四个观察者订阅发布/修订/下架/删除事件 | `apps/api/src/knowledge/knowledge-events.ts`、`apps/api/src/knowledge/observers/` |
| 单例 Singleton | `AppConfigService` 私有构造 + `getInstance()`，Nest 的 `useFactory` 也绑定到同一进程实例 | `apps/api/src/config/app-config.service.ts`、`apps/api/src/core/core.module.ts` |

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
│  ├─ api/                      NestJS 后端
│  │  ├─ src/
│  │  │  ├─ auth/               登录、注册、JWT、角色守卫
│  │  │  ├─ knowledge/          制度 CRUD、版本、发布、分类
│  │  │  │  ├─ domain/          Composite / Iterator / SectionParser
│  │  │  │  └─ observers/       4 个 Observer
│  │  │  ├─ search/             倒排索引、分词、IDF 排序
│  │  │  ├─ assistant/          会话、反馈、SSE、Factory Method、Proxy、LLM 网关
│  │  │  ├─ community/          通知、审计
│  │  │  ├─ dashboard/          工作台统计
│  │  │  ├─ system/             健康检查、架构自描述
│  │  │  ├─ core/               配置、缓存、限流
│  │  │  └─ seed/               演示数据
│  │  ├─ test/                  单元测试 + E2E
│  │  └─ .env.example
│  └─ web/                      React SPA
│     └─ src/
│        ├─ pages/              13 个页面组件（登录、工作台、问答、制度、管理、审计…）
│        ├─ components/         AppShell、模态框、Markdown、反馈态
│        ├─ context/            AuthContext、ToastContext
│        └─ lib/                API 客户端与类型
├─ docs/
│  ├─ 课程实践报告.md
│  ├─ screenshots/
│  └─ course/                   原始课程资料（PPT 提取文本、评分表）
└─ package.json                 pnpm workspace 根脚本
```

## 常用脚本

```powershell
pnpm dev           # 同时启动 API watch 与 Vite
pnpm build         # API + Web 生产构建
pnpm start:all     # 预览构建后的 API + Web
pnpm test          # API Vitest（单元 + E2E，用临时数据库）
pnpm typecheck     # 两个包各自严格 TypeScript 检查
pnpm lint          # 两个包各自 ESLint
```

API 测试覆盖：章节组合与迭代器、分词与本地摘录、无依据拒答、配置单例、缓存失效、按用户限流，以及完整业务链路“学生无权创建 → 管理员建分类 → 建草稿 → 草稿对学生不可见 → 发布 → 检索命中 → SSE 问答 → 缓存命中 → 反馈 → 修订生成 v2 → 版本可查 → 下架 → 删除”。测试使用临时 SQLite 文件，不污染演示数据库。

## API 速览

全局前缀 `/api`。除健康检查与登录注册外，需要 `Authorization: Bearer <token>`。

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
| GET | `/system/architecture` | 架构、模式、运行时的自描述（管理员） |

SSE 事件格式为 `data: {"type":"..."}\n\n`。`start` 携带 `conversationId` 与 `citations`；`meta` 标明 `provider` 与 `cached/fallback`；`delta` 携带文本片段；`done` 携带落库后的消息；在线失败切换本地时先发 `reset` 再继续流。

## 工程约定与已知边界

- 类型安全：后端 `strict: true`、DTO 白名单校验、统一异常过滤器；前端 `tsc -b` 严格检查。
- 安全：密码用 bcrypt 哈希；JWT 过期时间默认 7 天；Helmet 响应头；角色守卫；无管理员权限时返回 403；审计详情不保存用户敏感信息。
- 无外部服务：SQLite、索引、缓存、限流都在进程内，克隆后可离线运行。
- 已知边界：本地抽取式回答不会做同义改写，只保证“原文可核对”；向量检索、Rerank、多实例共享缓存、刷新令牌、附件上传属于可拓展方向。
- 本项目面向课程演示，不建议直接用于生产；生产化需要更完整的密钥管理、速率限制、数据库备份与权限审计策略。

## 参考与资料

- 课程原始资料与评审指标：`docs/course/`
- 项目实践报告（含模式协作者、测试记录与评分自评）：[docs/课程实践报告.md](docs/课程实践报告.md)
- 本 README 的“设计模式总览”对应评审表“设计模式的合理运用（40%）”项。
