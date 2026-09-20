import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import os from 'node:os';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/http-exception.filter';

function getAllowedOrigins(): string[] {
  const hosts = new Set<string>(['localhost', '127.0.0.1']);

  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.internal || address.family !== 'IPv4') {
        continue;
      }

      hosts.add(address.address);
    }
  }

  return [...hosts].flatMap((host) => [`http://${host}:3000`, `http://${host}:8081`, `http://${host}:19006`]);
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  const port = Number(process.env.PORT ?? 3001);

  // Limite la taille des payloads JSON/urlencoded (les uploads multipart sont
  // limités séparément dans les FileInterceptor).
  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { limit: '1mb', extended: true });

  // Le frontend Next proxifie /backend-api/* depuis 127.0.0.1 : on fait
  // confiance au X-Forwarded-For local pour retrouver l'IP réelle du client
  // (nécessaire au rate limiting par IP).
  app.set('trust proxy', 'loopback');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());

  app.enableCors({
    origin: getAllowedOrigins(),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
  await app.listen(port);
  console.log(`PrestigeBottles backend running on http://localhost:${port}`);
}
bootstrap();
