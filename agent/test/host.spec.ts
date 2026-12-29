import { existsSync } from 'node:fs';
import { it, expect } from 'vitest';
import { isolateHost } from '../src/host.js';

it('isolates Pi before it can resolve host configuration or provider credentials', () => {
  const env: NodeJS.ProcessEnv = {
    HOME: 'fixture-home',
    PI_CODING_AGENT_DIR: 'fixture-home',
    RIPPLESIGHT_AGENT_PORT: '8668',
    RIPPLESIGHT_DATABASE_URL: 'forbidden',
    PROVIDER_MARKER: 'forbidden',
  };
  const cleanup = isolateHost(env);
  const home = env.HOME ?? '';
  try {
    expect(existsSync(home)).toBe(true);
    expect(env.USERPROFILE).toBe(home);
    expect(env.PI_CODING_AGENT_DIR).toContain(home);
    expect(env.PI_OFFLINE).toBe('1');
    expect(env.RIPPLESIGHT_AGENT_PORT).toBe('8668');
    expect(env.RIPPLESIGHT_DATABASE_URL).toBeUndefined();
    expect(env.PROVIDER_MARKER).toBeUndefined();
    expect(Object.values(env)).not.toContain('fixture-home');
  } finally {
    cleanup();
  }
  expect(existsSync(home)).toBe(false);
});
