// Doit rester le premier import : charge .env.local avant les modules qui lisent l'environnement.
import './load-env';
import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, NestExpressApplication } from '@nestjs/platform-express';
import os from 'node:os';
import { AppModule } from './app.module';
import { validationError } from './common/api-errors';
import { API_PERMISSIONS_POLICY } from './common/api-security-headers';
import { AllExceptionsFilter } from './common/http-exception.filter';
import { verifiedProxyClientIp } from './common/proxy-client-ip';
import { LANG_HEADER, langOf, withLang } from './common/lang';
import { MAX_JSON_BODY_BYTES } from './common/upload.constants';
import { MetricsService } from './metrics/metrics.service';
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
  // Resolve the adapter from this workspace, even when npm hoists Nest core.
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    new ExpressAdapter(),
    { bodyParser: false },
  );
  const port = Number(process.env.PORT ?? 3001);

  // Limite la taille des payloads JSON/urlencoded (les uploads multipart sont
  // limités séparément dans les FileInterceptor).
  app.useBodyParser('json', { limit: MAX_JSON_BODY_BYTES });
  app.useBodyParser('urlencoded', { limit: MAX_JSON_BODY_BYTES, extended: true });

  // Seule une identité IP signée par Next est acceptée ; le XFF brut est ignoré.
  app.set('trust proxy', false);
  app.use((request: Request, _response: Response, next: NextFunction) => {
    const ip = verifiedProxyClientIp(request.headers, request.method, request.path);
    if (ip) Object.defineProperty(request, 'ip', { value: ip, configurable: true });
    next();
  });

  // Langue des textes générés (#203) : en-tête du relais web, sinon français.
  app.use((request: Request, _response: Response, next: NextFunction) =>
    withLang(langOf(request.headers[LANG_HEADER]) ?? 'fr', next),
  );

  // Protect API responses at their origin, including external Next.js rewrites.
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  app.use((_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    response.setHeader('Permissions-Policy', API_PERMISSIONS_POLICY);
    if (process.env.NODE_ENV === 'production') {
      response.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
    }
    next();
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationError,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter(app.get(MetricsService)));

  app.enableCors({
    origin: getAllowedOrigins(),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });
  await app.listen(port);
  console.log(`PrestigeBottles backend running on http://localhost:${port}`);
}
bootstrap();
