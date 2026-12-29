import { Test } from '@nestjs/testing';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { describe, expect, it, vi } from 'vitest';
import { AppModule } from './app.module.js';

describe('Agent diagnostics', () => {
  it('distinguishes an offline Pi host from a configured model', async () => {
    vi.stubEnv('RIPPLESIGHT_AGENT_DATABASE_URL', undefined);
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
      { logger: false },
    );
    try {
      await app.init();
      const live = await app.inject({ method: 'GET', url: '/health/live' });
      expect(live.json()).toEqual({ service: 'agent', status: 'up' });
      const ready = await app.inject({ method: 'GET', url: '/health/ready' });
      expect(ready.statusCode).toBe(503);
      expect(ready.json()).toEqual({
        service: 'agent',
        pi: 'online',
        database: 'unconfigured',
        model: 'unconfigured',
        code: 'AGENT_NOT_READY',
      });
      expect(
        (await app.inject({ method: 'POST', url: '/prompt' })).statusCode,
      ).toBe(404);
    } finally {
      await app.close();
      vi.unstubAllEnvs();
    }
  });
});
