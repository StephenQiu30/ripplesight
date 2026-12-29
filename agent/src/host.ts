import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Create the service's private home before importing Pi. The SDK can read paths during module initialization.
export function isolateHost(env: NodeJS.ProcessEnv) {
  const home = mkdtempSync(join(tmpdir(), 'ripplesight-agent-'));
  const allowed =
    /^(path|pathext|systemroot|windir|comspec|tmp|temp|tmpdir|lang|tz|node_env|ripplesight_agent_(host|port|database_url)|ripplesight_allow_network)$/i;
  for (const key of Object.keys(env)) {
    if (!allowed.test(key)) delete env[key];
  }
  for (const key of [
    'HOME',
    'USERPROFILE',
    'APPDATA',
    'LOCALAPPDATA',
    'XDG_CONFIG_HOME',
    'XDG_CACHE_HOME',
    'XDG_DATA_HOME',
  ])
    env[key] = home;
  env.PI_OFFLINE = '1';
  env.PI_CODING_AGENT_DIR = join(home, 'pi');
  return () => rmSync(home, { recursive: true, force: true });
}
