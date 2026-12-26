import { NestFactory } from '@nestjs/core';
import {
  NodeAdapter,
  NestNodeApplication,
  type NodeTrustProxy,
} from '@nestjs/platform-node';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';

function parseTrustProxy(value: string | undefined): NodeTrustProxy {
  const normalized = value?.trim().toLowerCase();
  if (!normalized || normalized === 'false') return false;
  if (normalized === 'true') return true;
  return normalized;
}

async function bootstrap() {
  const app = await NestFactory.create<NestNodeApplication>(
    AppModule,
    new NodeAdapter({
      trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
    }),
  );

  const config = app.get(ConfigService);

  configureApp(app);

  app.enableCors({
    origin: config.get<string>('CORS_ORIGIN'),
    credentials: true,
    methods: ['GET', 'POST', 'QUERY', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
  });

  app.use(helmet());

  const port = config.get<number>(
    'PORT',
    parseInt(process.env.PORT ?? '3000', 10),
  );
  await app.listen(port);

  const logger = new Logger('Bootstrap');
  logger.log(`Listening on port ${port}`);
}
await bootstrap();
