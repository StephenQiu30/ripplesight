import {
  Injectable,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { InMemoryCredentialStore } from '@earendil-works/pi-ai';
import {
  createAgentSession,
  createExtensionRuntime,
  ModelRuntime,
  SessionManager,
  SettingsManager,
  type AgentSession,
  type ResourceLoader,
} from '@earendil-works/pi-coding-agent';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Supplying a resource loader prevents discovery of host extensions, instructions and user settings.
function isolatedResources(): ResourceLoader {
  return {
    getExtensions: () => ({
      extensions: [],
      errors: [],
      runtime: createExtensionRuntime(),
    }),
    getSkills: () => ({ skills: [], diagnostics: [] }),
    getPrompts: () => ({ prompts: [], diagnostics: [] }),
    getThemes: () => ({ themes: [], diagnostics: [] }),
    getAgentsFiles: () => ({ agentsFiles: [] }),
    getSystemPrompt: () =>
      'Ripplesight. No tools or external resources are authorized.',
    getSystemPromptSource: () => undefined,
    getAppendSystemPrompt: () => [],
    getAppendSystemPromptSources: () => [],
    extendResources: () => {
      throw new Error('PI_RESOURCES_DENIED');
    },
    reload: () => Promise.resolve(),
  };
}

export function localRuntime() {
  return ModelRuntime.create({
    credentials: new InMemoryCredentialStore(),
    modelsPath: null,
    allowModelNetwork: false,
    refreshOnCreate: false,
  });
}

// Only a host-approved runtime and its exact model may enter a session. Never select a fallback.
export async function withSession<T>(
  runtime: ModelRuntime,
  provider: string,
  id: string,
  use: (session: AgentSession) => Promise<T>,
): Promise<T> {
  const model = runtime.getModel(provider, id);
  if (!model) throw new Error('PI_MODEL_UNAVAILABLE');
  const cwd = await mkdtemp(join(tmpdir(), 'ripplesight-pi-'));
  try {
    const settingsManager = SettingsManager.inMemory({
      cacheWarming: 'off',
      retry: { enabled: false, provider: { maxRetries: 0 } },
      compaction: { enabled: false },
    });
    settingsManager.setProjectTrusted(false);
    const { session, modelFallbackMessage } = await createAgentSession({
      modelRuntime: runtime,
      model,
      cwd,
      agentDir: cwd,
      settingsManager,
      sessionManager: SessionManager.inMemory(cwd),
      thinkingLevel: 'off',
      resourceLoader: isolatedResources(),
      tools: [],
      customTools: [],
    });
    try {
      await session.bindExtensions({});
      if (
        modelFallbackMessage ||
        session.model?.id !== id ||
        session.model.provider !== provider ||
        session.getAllTools().length ||
        session.getActiveToolNames().length
      )
        throw new Error('PI_SESSION_DENIED');
      return await use(session);
    } finally {
      try {
        await session.abort();
      } finally {
        session.dispose();
      }
    }
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

@Injectable()
export class PiHost implements OnModuleInit, OnModuleDestroy {
  private runtime?: ModelRuntime;
  async onModuleInit() {
    try {
      this.runtime = await localRuntime();
    } catch {
      this.runtime = undefined;
    }
  }
  get status() {
    return this.runtime ? 'online' : 'offline';
  }
  async onModuleDestroy() {
    await this.runtime?.dispose();
    this.runtime = undefined;
  }
}
