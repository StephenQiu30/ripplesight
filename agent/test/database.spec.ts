import { describe, it, expect, vi } from 'vitest';
import { AppService, isRuntimeDatabase } from '../src/app.service.js';

const target = process.env.RIPPLESIGHT_TEST_AGENT_URL;
describe('Prisma runtime isolation', () => {
  it.skipIf(!target)(
    'verifies the actual runtime permissions on the isolated database',
    async () => {
      if (
        !target ||
        !isRuntimeDatabase(target) ||
        new URL(target).hostname !== '127.0.0.1' ||
        !new URL(target).pathname.startsWith('/hotkey_test_')
      )
        throw new Error('unsafe test target');
      vi.stubEnv('RIPPLESIGHT_AGENT_DATABASE_URL', target);
      const db = new AppService();
      try {
        expect(await db.database()).toBe('online');
      } finally {
        await db.onModuleDestroy();
        vi.unstubAllEnvs();
      }
    },
  );
});
