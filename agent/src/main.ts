import 'reflect-metadata';
import { isIP } from 'node:net';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { isolateHost } from './host.js';

async function bootstrap() {
  const host = process.env.RIPPLESIGHT_AGENT_HOST ?? '127.0.0.1';
  const port = Number(process.env.RIPPLESIGHT_AGENT_PORT ?? 8668);
  if (
    !isIP(host) ||
    (!['127.0.0.1', '::1'].includes(host) &&
      process.env.RIPPLESIGHT_ALLOW_NETWORK !== '1') ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  )
    throw new Error('BIND_DENIED');
  const cleanup = isolateHost(process.env);
  process.once('exit', cleanup);
  const { AppModule } = await import('./app.module.js');
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      logger: false,
      requestTimeout: 5000,
      bodyLimit: 8192,
    }),
    { logger: false, abortOnError: false },
  );
  app.enableShutdownHooks([], { useProcessExit: true });
  try {
    await app.listen(port, host);
  } catch (error) {
    await app.close();
    throw error;
  }
}

bootstrap().catch(() => {
  console.error('agent_start_failed');
  process.exitCode = 1;
});
