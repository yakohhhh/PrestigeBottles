import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import os from 'node:os';
import { AppModule } from './app.module';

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
  const app = await NestFactory.create(AppModule);
  const port = Number(process.env.PORT ?? 3001);

  app.enableCors({
    origin: getAllowedOrigins(),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
  await app.listen(port);
  console.log(`PrestigeBottles backend running on http://localhost:${port}`);
}
bootstrap();
