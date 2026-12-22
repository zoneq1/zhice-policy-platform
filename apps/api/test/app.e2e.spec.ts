import { mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

interface SseEvent {
  type: string;
  cached?: boolean;
  fallback?: boolean;
  citations?: Array<{ documentId: string }>;
  message?: { id: string; content: string; feedback?: string | null };
}

let app: INestApplication;
let tempDirectory: string;
let resetConfig: (() => void) | undefined;
let adminToken = '';
let studentToken = '';

function parseSse(body: string): SseEvent[] {
  return body
    .split(/\n\n+/)
    .map((block) => block.trim())
    .filter((block) => block.startsWith('data:'))
    .map((block) => JSON.parse(block.replace(/^data:\s*/, '')) as SseEvent);
}

async function login(email: string, password: string): Promise<string> {
  const response = await request(app.getHttpServer()).post('/api/auth/login').send({ email, password });
  expect(response.status).toBe(200);
  return response.body.token as string;
}

beforeAll(async () => {
  tempDirectory = mkdtempSync(join(tmpdir(), 'zhice-api-test-'));
  process.env.NODE_ENV = 'test';
  process.env.ZHICE_ENV_FILE = join(tempDirectory, 'missing.env');
  process.env.DATABASE_PATH = join(tempDirectory, 'zhice-test.db');
  process.env.SEED_DEMO = 'true';
  process.env.LLM_API_KEY = '';
  process.env.JWT_SECRET = 'vitest-only-secret';
  process.env.QA_RATE_LIMIT_PER_MINUTE = '100';
  process.env.QA_STREAM_DELAY_MS = '0';
  process.env.QA_CACHE_TTL_MS = '60000';

  // Nest 的依赖注入依赖 TypeScript 发射的装饰器元数据。
  // Vitest 的 esbuild 转译不生成该元数据，因此端到端测试加载 `nest build`
  // 生成的 CJS 产物来运行真实的 DI 容器，而不是绕过容器手工实例化服务。
  // `pnpm --filter @zhice/api test` 会把工作目录设为 apps/api。
  const requireFromApi = createRequire(join(process.cwd(), 'package.json'));
  execFileSync(process.execPath, [requireFromApi.resolve('@nestjs/cli/bin/nest.js'), 'build'], {
    cwd: process.cwd(),
    stdio: 'inherit',
  });
  const { AppConfigService } = requireFromApi('./dist/config/app-config.service.js') as typeof import('../src/config/app-config.service');
  AppConfigService.resetForTests();
  resetConfig = AppConfigService.resetForTests.bind(AppConfigService);

  const { Test } = requireFromApi('@nestjs/testing') as typeof import('@nestjs/testing');
  const { AppModule } = requireFromApi('./dist/app.module.js') as typeof import('../src/app.module');
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
});

afterAll(async () => {
  await app?.close();
  resetConfig?.();
  if (tempDirectory) rmSync(tempDirectory, { recursive: true, force: true });
  delete process.env.ZHICE_ENV_FILE;
  delete process.env.DATABASE_PATH;
  delete process.env.SEED_DEMO;
  delete process.env.LLM_API_KEY;
  delete process.env.JWT_SECRET;
  delete process.env.QA_RATE_LIMIT_PER_MINUTE;
  delete process.env.QA_STREAM_DELAY_MS;
  delete process.env.QA_CACHE_TTL_MS;
});

describe('知策 API 端到端验收', () => {
  it('健康检查可用，登录后按角色授权', async () => {
    const health = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(health.body).toMatchObject({ status: 'ok', service: 'zhice-api' });

    await request(app.getHttpServer()).get('/api/documents').expect(401);

    adminToken = await login('admin@zhice.local', 'Zhice@2026');
    studentToken = await login('student@zhice.local', 'Student@2026');
    expect(adminToken.length).toBeGreaterThan(20);
    expect(studentToken.length).toBeGreaterThan(20);

    const me = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect(me.body.user).toMatchObject({ role: 'member', email: 'student@zhice.local' });

    await request(app.getHttpServer())
      .post('/api/categories')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ name: '无权创建', description: '学生不得创建分类。' })
      .expect(403);
  });

  it('制度从草稿到发布进入检索与问答，修订后版本可查', async () => {
    const unique = `火星打印补贴${Date.now()}`;
    const category = await request(app.getHttpServer())
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: '验收测试分类', description: '自动化验收测试临时创建。', accent: '#c26a3d' })
      .expect(201);

    const created = await request(app.getHttpServer())
      .post('/api/documents')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: `${unique}管理办法`,
        categoryId: category.body.id,
        summary: '用于端到端验证草稿、发布、检索和问答联动。',
        tags: ['自动化验收'],
        content: [
          '## 适用范围',
          '',
          '本办法适用于火星打印补贴的申请、审核与发放。在校学生和教职工均可以自愿申请。',
          '',
          '## 补贴标准',
          '',
          '每学期按实际打印支出给予补贴，最高不超过规定额度。',
        ].join('\n'),
        changeNote: '自动化验收初稿',
      })
      .expect(201);

    const documentId = created.body.id as string;
    expect(created.body.status).toBe('draft');

    const hiddenFromStudent = await request(app.getHttpServer())
      .get('/api/documents')
      .query({ keyword: unique })
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect(hiddenFromStudent.body.items).toHaveLength(0);

    const published = await request(app.getHttpServer())
      .post(`/api/documents/${documentId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ changeNote: '自动化验收发布' })
      .expect(201);
    expect(published.body).toMatchObject({ id: documentId, status: 'published' });

    const found = await request(app.getHttpServer())
      .get('/api/documents')
      .query({ keyword: unique })
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect(found.body.items.map((item: { id: string }) => item.id)).toContain(documentId);

    const question = `${unique}管理办法的适用对象是谁？`;
    const firstAsk = await request(app.getHttpServer())
      .post('/api/assistant/ask')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ question })
      .expect(200);
    expect(firstAsk.headers['content-type']).toContain('text/event-stream');

    const firstEvents = parseSse(firstAsk.text);
    const start = firstEvents.find((event) => event.type === 'start');
    expect(start?.citations?.some((citation) => citation.documentId === documentId)).toBe(true);
    expect(start?.citations?.every((citation) => citation.documentId === documentId)).toBe(true);
    const done = firstEvents.find((event) => event.type === 'done');
    expect(done?.message?.content).toContain('火星打印补贴');
    expect(done?.message?.content).toContain('学生');
    expect(done?.cached).toBe(false);

    const assistantMessageId = done?.message?.id as string;
    const feedback = await request(app.getHttpServer())
      .patch(`/api/assistant/messages/${assistantMessageId}/feedback`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ value: 'down', note: '自动化验收反馈' })
      .expect(200);
    expect(feedback.body.message).toMatchObject({ feedback: 'down', feedbackNote: '自动化验收反馈' });

    const secondAsk = await request(app.getHttpServer())
      .post('/api/assistant/ask')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ question })
      .expect(200);
    const secondEvents = parseSse(secondAsk.text);
    expect(secondEvents.find((event) => event.type === 'meta')?.cached).toBe(true);
    expect(secondEvents.find((event) => event.type === 'done')?.cached).toBe(true);

    const revised = await request(app.getHttpServer())
      .patch(`/api/documents/${documentId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ summary: '修订后的摘要。', changeNote: '自动化验收修订' })
      .expect(200);
    expect(revised.body.version).toBe(2);

    const versions = await request(app.getHttpServer())
      .get(`/api/documents/${documentId}/versions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(versions.body.items.map((item: { version: number }) => item.version)).toEqual(
      expect.arrayContaining([1, 2]),
    );

    await request(app.getHttpServer())
      .post(`/api/documents/${documentId}/unpublish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    const afterUnpublish = await request(app.getHttpServer())
      .get('/api/documents')
      .query({ keyword: unique })
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect(afterUnpublish.body.items).toHaveLength(0);

    await request(app.getHttpServer())
      .delete(`/api/documents/${documentId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/documents/${documentId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });
});
