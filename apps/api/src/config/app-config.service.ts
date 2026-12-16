import { Injectable } from '@nestjs/common';
import { config as loadDotenv } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

export interface LlmConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
  configured: boolean;
}

export interface QaConfig {
  topK: number;
  cacheTtlMs: number;
  rateLimitPerMinute: number;
  streamDelayMs: number;
}

/**
 * GoF Singleton：进程级配置只有一个实例。
 * Nest 的普通 Provider 也默认以单例方式管理；这里显式保留私有构造函数与 getInstance，
 * 让“唯一配置源”这一约束不依赖框架的默认行为。
 */
@Injectable()
export class AppConfigService {
  private static instance: AppConfigService | undefined;

  readonly instanceId = randomUUID();
  readonly port: number;
  readonly appOrigin: string;
  readonly databasePath: string;
  readonly jwtSecret: string;
  readonly jwtExpiresIn: string;
  readonly seedDemo: boolean;
  readonly llm: LlmConfig;
  readonly qa: QaConfig;
  readonly nodeEnv: string;

  private constructor() {
    const envFile = process.env.ZHICE_ENV_FILE ?? resolve(process.cwd(), '.env');
    loadDotenv({ path: envFile, quiet: true });

    this.nodeEnv = process.env.NODE_ENV ?? 'development';
    this.port = this.numberFromEnv('PORT', 3000);
    this.appOrigin = process.env.APP_ORIGIN ?? 'http://127.0.0.1:5173';
    const rawDatabasePath = process.env.DATABASE_PATH ?? './data/zhice.db';
    this.databasePath =
      rawDatabasePath === ':memory:' ? rawDatabasePath : resolve(process.cwd(), rawDatabasePath);
    this.jwtSecret = process.env.JWT_SECRET ?? 'zhice-local-dev-secret-change-before-deploy';
    this.jwtExpiresIn = process.env.JWT_EXPIRES_IN ?? '7d';
    this.seedDemo = process.env.SEED_DEMO !== 'false';

    const apiKey = (process.env.LLM_API_KEY ?? '').trim();
    const baseUrl = (process.env.LLM_BASE_URL ?? 'https://api.deepseek.com').trim().replace(/\/$/, '');
    const model = (process.env.LLM_MODEL ?? 'deepseek-chat').trim();
    this.llm = {
      apiKey,
      baseUrl,
      model,
      timeoutMs: this.numberFromEnv('LLM_TIMEOUT_MS', 45_000),
      configured: apiKey.length > 0 && baseUrl.length > 0 && model.length > 0,
    };

    this.qa = {
      topK: this.numberFromEnv('QA_TOP_K', 4, 1, 8),
      cacheTtlMs: this.numberFromEnv('QA_CACHE_TTL_MS', 600_000),
      rateLimitPerMinute: this.numberFromEnv('QA_RATE_LIMIT_PER_MINUTE', 20, 1, 120),
      streamDelayMs: this.numberFromEnv('QA_STREAM_DELAY_MS', 14, 0, 200),
    };
  }

  static getInstance(): AppConfigService {
    AppConfigService.instance ??= new AppConfigService();
    return AppConfigService.instance;
  }

  /** 仅供自动化测试在切换临时数据库后重置单例。 */
  static resetForTests(): void {
    AppConfigService.instance = undefined;
  }

  private numberFromEnv(name: string, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
    const parsed = Number(process.env[name]);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, Math.trunc(parsed)));
  }
}
