import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import os from 'node:os';
import { AppModule } from './app.module';
import type { Request, Response, NextFunction } from 'express';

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

  // Protect API responses at their origin, including external Next.js rewrites.
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (process.env.NODE_ENV === 'production') {
      response.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    }
    next();
  });

  app.enableCors({
    origin: getAllowedOrigins(),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
  await app.listen(port);
  console.log(`PrestigeBottles backend running on http://localhost:${port}`);
}
bootstrap();
