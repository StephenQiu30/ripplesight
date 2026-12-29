import { createAssistantMessageEventStream } from '@earendil-works/pi-ai';
import { describe, expect, it, vi } from 'vitest';
import { localRuntime, withSession } from '../src/pi.js';
import { isRuntimeDatabase } from '../src/app.service.js';

describe('Pi Native', () => {
  it('refuses missing models, never calls the network and starts each session empty', async () => {
    const fetch = vi.fn(() => {
      throw new Error('network disabled');
    });
    vi.stubGlobal('fetch', fetch);
    const runtime = await localRuntime();
    try {
      await expect(
        withSession(runtime, 'fixture', 'absent', async () => {}),
      ).rejects.toThrow('PI_MODEL_UNAVAILABLE');
      const cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
      const calls: string[] = [];
      runtime.registerProvider('fixture', {
        baseUrl: 'https://fixture.invalid',
        apiKey: 'fixture',
        api: 'fixture-wire',
        models: [
          {
            type: 'chat',
            id: 'synth',
            name: 'Synthetic',
            reasoning: false,
            input: ['text'],
            cost,
            contextWindow: 32000,
            maxTokens: 2048,
          },
        ],
        streamSimple: (_model, context) => {
          calls.push(JSON.stringify(context));
          const stream = createAssistantMessageEventStream();
          stream.push({
            type: 'done',
            reason: 'stop',
            message: {
              role: 'assistant',
              api: 'fixture-wire',
              provider: 'fixture',
              model: 'synth',
              timestamp: 1,
              stopReason: 'stop',
              content: [{ type: 'text', text: 'offline reply' }],
              usage: {
                input: 1,
                output: 1,
                cacheRead: 0,
                cacheWrite: 0,
                totalTokens: 2,
                cost: { ...cost, total: 0 },
              },
            },
          });
          return stream;
        },
      });
      for (const input of ['first-isolated', 'second-isolated']) {
        await withSession(runtime, 'fixture', 'synth', async (session) => {
          expect(session.messages).toHaveLength(0);
          await session.reload();
          expect(session.getAllTools()).toEqual([]);
          expect(session.getActiveToolNames()).toEqual([]);
          await session.prompt(input, { expandPromptTemplates: false });
          expect(session.messages.map((m) => m.role)).toEqual([
            'system',
            'user',
            'assistant',
          ]);
          expect(session.messages.at(-1)).toMatchObject({
            role: 'assistant',
            content: [{ type: 'text', text: 'offline reply' }],
          });
        });
      }
      expect(calls).toHaveLength(2);
      expect(calls[1]).not.toContain('first-isolated');
      expect(calls[1]).not.toContain('Ripplesight 工程规范');
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      await runtime.dispose();
      vi.unstubAllGlobals();
    }
  }, 20000);

  it('rejects legacy databases, mixed roles and session overrides before connecting', () => {
    const url = new URL('postgresql://localhost/hotkey');
    url.username = 'ripplesight_agent_runtime';
    expect(isRuntimeDatabase(url.href)).toBe(false);
    url.pathname = '/hotkey_test_isolated';
    expect(isRuntimeDatabase(url.href)).toBe(true);
    url.searchParams.set('options', '-csearch_path=business');
    expect(isRuntimeDatabase(url.href)).toBe(false);
    url.search = '';
    url.username = 'ripplesight_business_runtime';
    expect(isRuntimeDatabase(url.href)).toBe(false);
  });
});
