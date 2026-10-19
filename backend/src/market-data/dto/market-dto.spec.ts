import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { ImportRequestDto, TriggerSyncDto } from './market-admin.dto';
import { ListAuctionsQueryDto, ListMarketWinesQueryDto } from './market-query.dto';

/** Même configuration que le ValidationPipe Nest et `validateDto` (Next). */
async function check<T extends object>(type: new () => T, input: Record<string, unknown>) {
  const dto = plainToInstance(type, input);
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  return { dto, errors: errors.map((e) => e.property) };
}

describe('DTO des routes marché', () => {
  it('convertit la requête et applique les défauts (éligibles seulement)', async () => {
    const { dto, errors } = await check(ListMarketWinesQueryDto, { page: '2', pageSize: '50', region: 'Bordeaux', vintage: 'NV' });
    expect(errors).toEqual([]);
    expect(dto).toMatchObject({ page: 2, pageSize: 50, region: 'Bordeaux', vintage: 'NV', eligibleOnly: true });
    expect((await check(ListMarketWinesQueryDto, { eligibleOnly: 'false' })).dto.eligibleOnly).toBe(false);
  });

  it('refuse paramètres inconnus et valeurs hors contrat', async () => {
    expect((await check(ListMarketWinesQueryDto, { bogus: '1' })).errors).toEqual(['bogus']);
    expect((await check(ListMarketWinesQueryDto, { pageSize: '500', wineType: 'whisky', sortBy: 'price' })).errors).toEqual(['pageSize', 'wineType', 'sortBy']);
    expect((await check(ListAuctionsQueryDto, { from: 'hier', sourceId: 'Sothebys!' })).errors).toEqual(['sourceId', 'from']);
    expect((await check(TriggerSyncDto, { sourceId: 'liv-ex' })).errors).toEqual([]);
    expect((await check(ImportRequestDto, { sourceId: 'import-manuel', format: 'xlsx', content: '' })).errors).toEqual(['format', 'content']);
  });
});
