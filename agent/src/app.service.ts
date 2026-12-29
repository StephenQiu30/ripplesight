import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

export function isRuntimeDatabase(value: string) {
  try {
    const url = new URL(value);
    return (
      ['postgres:', 'postgresql:'].includes(url.protocol) &&
      !!url.hostname &&
      url.username === 'ripplesight_agent_runtime' &&
      /^\/(ripplesight|hotkey_test_[a-z0-9_]+)$/.test(url.pathname) &&
      [...url.searchParams.keys()].every((key) => key === 'sslmode')
    );
  } catch {
    return false;
  }
}

@Injectable()
export class AppService implements OnModuleDestroy {
  private readonly url = process.env.RIPPLESIGHT_AGENT_DATABASE_URL;
  private client?: PrismaClient;

  async database(): Promise<'unconfigured' | 'online' | 'offline'> {
    if (!this.url) return 'unconfigured';
    if (!isRuntimeDatabase(this.url)) return 'offline';
    try {
      this.client ??= new PrismaClient({
        adapter: new PrismaPg(
          {
            connectionString: this.url,
            connectionTimeoutMillis: 1200,
            statement_timeout: 1200,
            query_timeout: 1500,
            max: 2,
          },
          { schema: 'agent' },
        ),
        log: [],
      });
      const rows = await this.client.$queryRaw<{ allowed: boolean }[]>`
   SELECT current_user = 'ripplesight_agent_runtime'
   AND current_schema = 'agent'
   AND has_schema_privilege('agent','USAGE')
   AND NOT has_schema_privilege('agent','CREATE')
   AND NOT has_schema_privilege('business','USAGE')
   AND NOT has_schema_privilege('business','CREATE')
   AND NOT has_schema_privilege('public','CREATE') AS allowed`;
      return rows[0]?.allowed === true ? 'online' : 'offline';
    } catch {
      // Do not forward adapter exceptions or connection parameters to HTTP or logs.
      return 'offline';
    }
  }
  async onModuleDestroy() {
    await this.client?.$disconnect();
  }
}
