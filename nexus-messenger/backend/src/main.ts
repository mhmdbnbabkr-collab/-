import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  app.use(helmet());

  const rawCors = config.get<string>('CORS_ORIGIN', '*');
  const corsOrigins =
    rawCors === '*'
      ? true
      : rawCors
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean);
  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('NEXUS Messenger API')
    .setDescription('Multi-transport messaging backend — Phase 3 Auth & Device Identity')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const rawPort = config.get<string | number>('BACKEND_PORT', 3000);
  const port = Number.isInteger(Number(rawPort)) && Number(rawPort) > 0 ? Number(rawPort) : 3000;

  await app.listen(port, '0.0.0.0');
  logger.log(`NEXUS backend listening on http://0.0.0.0:${port}/api/v1`);
  logger.log(`OpenAPI docs available at http://0.0.0.0:${port}/api/docs`);
}

void bootstrap();
