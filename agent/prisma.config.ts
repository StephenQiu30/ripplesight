import { defineConfig } from 'prisma/config';

// Configuration is optional for offline generation. Never fall back to a runtime login.
function migrationUrl() {
  const value = process.env.RIPPLESIGHT_AGENT_MIGRATION_URL;
  if (!value) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('INVALID_MIGRATION_TARGET');
  }
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !url.hostname ||
    url.username !== 'ripplesight_agent_migrator' ||
    !/^\/(ripplesight|hotkey_test_[a-z0-9_]+)$/.test(url.pathname) ||
    [...url.searchParams.keys()].some((key) => key !== 'sslmode')
  )
    throw new Error('INVALID_MIGRATION_TARGET');
  url.searchParams.set('schema', 'agent');
  return url.href;
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: migrationUrl() },
});
