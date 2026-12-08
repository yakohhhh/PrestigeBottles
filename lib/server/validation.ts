import 'reflect-metadata';
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { plainToInstance, type ClassConstructor } from 'class-transformer';
import { validate } from 'class-validator';
import { MAX_JSON_BODY_BYTES } from '@/backend/src/common/upload.constants';

/** Reuse the Nest DTO contract in Next's serverless handlers. */
export async function validateDto<T extends object>(type: ClassConstructor<T>, input: unknown): Promise<T> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Un objet JSON est requis');
  const dto = plainToInstance(type, input);
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  if (errors.length) throw new BadRequestException('Données invalides : ' + errors.map(e => e.property).join(', '));
  return dto;
}

export async function readBoundedBody(request: Request, limit: number): Promise<Uint8Array> {
  if (Number(request.headers.get('content-length')) > limit) throw new PayloadTooLargeException();
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new PayloadTooLargeException();
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks);
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const bytes = await readBoundedBody(request, MAX_JSON_BODY_BYTES);
  try {
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch { /* Do not expose parser details. */ }
  throw new BadRequestException('Un objet JSON valide est requis');
}
