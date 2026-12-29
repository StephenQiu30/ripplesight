import {
  Controller,
  Get,
  Header,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AppService } from './app.service.js';
import { PiHost } from './pi.js';

@Controller('health')
export class AppController {
  constructor(
    @Inject(AppService) private readonly app: AppService,
    @Inject(PiHost) private readonly pi: PiHost,
  ) {}
  @Get('live')
  @Header('Cache-Control', 'no-store')
  live() {
    return { service: 'agent', status: 'up' };
  }
  @Get('ready')
  @Header('Cache-Control', 'no-store')
  async ready() {
    // This bootstrap has no approved provider. A loaded SDK cannot authorize inference.
    throw new ServiceUnavailableException({
      service: 'agent',
      pi: this.pi.status,
      database: await this.app.database(),
      model: 'unconfigured',
      code: 'AGENT_NOT_READY',
    });
  }
}
