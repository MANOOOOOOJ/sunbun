import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { configureSunbunApiApp } from './app-bootstrap.util';
import { AppModule } from './app.module';
import { initSentry } from './common/security/sentry.util';

async function bootstrap(): Promise<void> {
  initSentry();

  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true, // Preserves raw request buffer for payment webhook HMAC verification
  });

  const { nodeEnv, port, apiPrefix } = configureSunbunApiApp(app, logger);

  await app.listen(port);
  logger.log(`Sunbun API listening on http://localhost:${port}/${apiPrefix}`);
  if (nodeEnv !== 'production') {
    logger.log(`Swagger docs available at http://localhost:${port}/api/docs`);
  }
}

void bootstrap();
