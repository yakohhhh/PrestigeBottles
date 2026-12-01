import { brandFromProduct, classifyBarcodeProduct, containedCandidate, originFromCategories, wineNameFromProduct } from './barcode-product';
import type { WineTypeCode } from './contract';
import { normalizeBarcode, type WineMatcher } from './matcher';
import { matchKey, normalizeCountry, regionFromText, slugify } from './normalize';
import type { MarketStore, NewWine, ProducerRow } from './store';
import type { AppellationRecord, BarcodeProductRecord, ProducerKind, ProducerRecord, WineRecord, WineRegionCode } from './types';

export interface ReferenceReport {
  producersCreated: number;
  producersUpdated: number;
  /**
   * Fiches de vin (LWIN, Wikidata…) rapprochées d'un vin déjà au référentiel,
   * par identifiant LWIN ou nom exact, complétées ou non (#264).
   */
  winesMatched: number;
  winesCreated: number;
  winesUpdated: number;
  skipped: Record<string, number>;
}

/** Type de producteur déduit du nom (« Château … », « Domaine … ») et de la région. */
export function producerKindFromName(name: string, region?: WineRegionCode): ProducerKind {
  const key = matchKey(name);
  if (/^(chateau|clos|vieux chateau)\b/.test(key)) return 'chateau';
  if (/^(domaine|dom)\b/.test(key)) return 'domaine';
  if (/\b(cooperative|cave cooperative|union des producteurs)\b/.test(key)) return 'cooperative';
  if (region === 'Champagne') return 'maison_champagne';
  if (/^maison\b/.test(key)) return 'negociant';
  return 'autre';
}

/**
 * Écriture du référentiel (producteurs, appellations, vins) depuis les
 * connecteurs de référence (LWIN, Wikidata, imports avec producteur).
 * Ne crée jamais de vin depuis un titre d'annonce : seuls les appelants
 * explicitement autorisés passent par ici.
 */
export class ReferenceWriter {
  private producersBySlug = new Map<string, ProducerRow>();
  private producersByKey = new Map<string, ProducerRow>();
  private producersByWikidata = new Map<string, ProducerRow>();
  private appellations = new Map<string, string>();
  private appellationRows: { id: string; name: string; region?: WineRegionCode }[] = [];
  private wineSlugs = new Set<string>();
  private loaded = false;
  readonly report: ReferenceReport = { producersCreated: 0, producersUpdated: 0, winesMatched: 0, winesCreated: 0, winesUpdated: 0, skipped: {} };

  constructor(
    private readonly store: MarketStore,
    private readonly matcher: WineMatcher,
    existingWineSlugs: Iterable<string> = [],
  ) {
    for (const slug of existingWineSlugs) this.wineSlugs.add(slug);
  }

  private skip(reason: string): void {
    this.report.skipped[reason] = (this.report.skipped[reason] ?? 0) + 1;
  }

  private remember(producer: ProducerRow): void {
    this.producersBySlug.set(producer.slug, producer);
    this.producersByKey.set(matchKey(producer.name), producer);
    if (producer.wikidataId) this.producersByWikidata.set(producer.wikidataId, producer);
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    for (const producer of await this.store.loadProducers()) this.remember(producer);
    this.appellationRows = await this.store.loadAppellations();
    for (const appellation of this.appellationRows) this.appellations.set(matchKey(appellation.name), appellation.id);
    this.loaded = true;
  }

  private findProducer(record: ProducerRecord): ProducerRow | undefined {
    return (
      (record.wikidataId ? this.producersByWikidata.get(record.wikidataId) : undefined) ??
      this.producersBySlug.get(slugify(record.name)) ??
      this.producersByKey.get(matchKey(record.name))
    );
  }

  /**
   * Producteur d'une marque publiée : clé exacte, sinon unique producteur
   * dont le nom prolonge la marque (« Veuve Clicquot » → « Veuve Clicquot
   * Ponsardin »), jamais sur un seul mot ni sur « Château » / « Domaine » seul.
   */
  private findProducerForBrand(brand: string): ProducerRow | undefined {
    const exact = this.findProducer({ name: brand });
    if (exact) return exact;
    const key = matchKey(brand);
    const distinctive = key.split(' ').filter((token) => !['chateau', 'domaine', 'maison', 'champagne', 'clos'].includes(token));
    if (distinctive.length < 2) return undefined;
    const candidates = [...new Set(this.producersByKey.values())].filter((producer) => matchKey(producer.name).startsWith(`${key} `));
    return candidates.length === 1 ? candidates[0] : undefined;
  }

  /** Producteurs : complète l'existant (Wikidata, site) et crée les nouveaux si autorisé. */
  async upsertProducers(records: ProducerRecord[], create: boolean): Promise<void> {
    await this.load();
    const toCreate = new Map<string, ProducerRecord>();
    for (const record of records) {
      const name = record.name?.trim();
      if (!name || name.length > 200 || !slugify(name)) {
        this.skip('producteur_invalide');
        continue;
      }
      // « Veuve Clicquot » (Wikidata) complète « Veuve Clicquot Ponsardin » du référentiel au lieu d'en créer un doublon.
      const existing = this.findProducer(record) ?? this.findProducerForBrand(name);
      if (existing) {
        const patch: { wikidataId?: string; website?: string } = {};
        if (record.wikidataId && !existing.wikidataId && !this.producersByWikidata.has(record.wikidataId)) patch.wikidataId = record.wikidataId;
        if (record.website && /^https:\/\//.test(record.website)) patch.website = record.website;
        if (patch.wikidataId) {
          await this.store.updateProducer(existing.id, patch);
          existing.wikidataId = patch.wikidataId;
          this.remember(existing);
          this.report.producersUpdated += 1;
        }
        continue;
      }
      if (!create) {
        this.skip('producteur_inconnu');
        continue;
      }
      toCreate.set(slugify(name), { ...record, name });
    }
    await this.createProducers([...toCreate.values()]);
  }

  private async createProducers(records: ProducerRecord[]): Promise<void> {
    if (records.length === 0) return;
    const inserted = await this.store.insertProducers(
      records.map((record) => {
        const region = record.region ?? 'Autre';
        return {
          name: record.name,
          slug: slugify(record.name),
          kind: record.kind ?? producerKindFromName(record.name, region),
          region,
          country: normalizeCountry(record.country) ?? 'FR',
          wikidataId: record.wikidataId && /^Q\d+$/.test(record.wikidataId) ? record.wikidataId : null,
          website: record.website && /^https:\/\//.test(record.website) ? record.website : null,
        };
      }),
    );
    for (const producer of inserted) this.remember(producer);
    this.report.producersCreated += inserted.length;
  }

  private async resolveProducer(record: ProducerRecord, create: boolean): Promise<ProducerRow | undefined> {
    const existing = this.findProducer(record);
    if (existing || !create) return existing;
    await this.createProducers([record]);
    return this.findProducer(record);
  }

  private async resolveAppellation(record: AppellationRecord | null | undefined): Promise<string | null> {
    if (!record?.name) return null;
    const key = matchKey(record.name);
    const known = this.appellations.get(key);
    if (known) return known;
    const [created] = await this.store.insertAppellations([
      {
        name: record.name.slice(0, 200),
        slug: slugify(record.name),
        region: record.region,
        country: normalizeCountry(record.country) ?? 'FR',
        designation: record.designation ?? null,
      },
    ]);
    if (created) this.appellations.set(key, created.id);
    return created?.id ?? null;
  }

  private uniqueSlug(name: string, hints: string[]): string {
    const base = slugify(name).slice(0, 180) || 'vin';
    if (!this.wineSlugs.has(base)) return base;
    for (const hint of hints) {
      const candidate = `${base}-${slugify(hint)}`.slice(0, 200);
      if (hint && !this.wineSlugs.has(candidate)) return candidate;
    }
    for (let i = 2; ; i += 1) if (!this.wineSlugs.has(`${base}-${i}`)) return `${base}-${i}`;
  }

  /**
   * Vins du référentiel : rattachement par LWIN puis par nom exact (jamais
   * approché : un LWIN mal rattaché fausserait toutes les cotes), sinon
   * création si le producteur est connu (ou créable).
   */
  async upsertWines(records: WineRecord[], createProducers: boolean): Promise<void> {
    await this.load();
    const pending: { row: NewWine; record: WineRecord }[] = [];
    const seen = new Set<string>();
    for (const record of records) {
      if (!record.name?.trim() || record.name.length > 200) {
        this.skip('vin_invalide');
        continue;
      }
      const identity = record.lwin7 || `${matchKey(record.producer.name)}|${matchKey(record.name)}`;
      if (seen.has(identity)) {
        this.skip('doublon_dans_le_lot');
        continue;
      }
      seen.add(identity);
      const match = await this.matcher.match(
        { wineName: record.name, producer: record.producer.name, lwin: record.lwin7 },
        { fuzzy: false },
      );
      if (match) {
        this.report.winesMatched += 1;
        const entry = this.matcher.entry(match.wineId);
        if (entry) {
          const patch: { lwin7?: string; classification?: string } = {};
          if (record.lwin7 && !entry.lwin7) patch.lwin7 = record.lwin7;
          if (record.classification && !entry.classification) patch.classification = record.classification;
          if (patch.lwin7 || patch.classification) {
            await this.store.updateWine(entry.wineId, patch);
            entry.lwin7 = patch.lwin7 ?? entry.lwin7;
            entry.classification = patch.classification ?? entry.classification;
            this.matcher.add(entry);
            this.report.winesUpdated += 1;
          }
        }
        continue;
      }
      const producer = await this.resolveProducer(record.producer, createProducers);
      if (!producer) {
        this.skip('producteur_inconnu');
        continue;
      }
      const row = await this.newWine(record, producer);
      pending.push({ row, record });
    }
    await this.insertPending(pending);
  }

  private async newWine(record: WineRecord, producer: ProducerRow): Promise<NewWine> {
    const region: WineRegionCode = record.wineType === 'champagne' ? 'Champagne' : record.region;
    const slug = this.uniqueSlug(record.name, [record.lwin7 ?? '', producer.name]);
    this.wineSlugs.add(slug);
    return {
      producerId: producer.id,
      appellationId: await this.resolveAppellation(record.appellation),
      name: record.name.trim(),
      slug,
      lwin7: record.lwin7 && /^\d{7}$/.test(record.lwin7) ? record.lwin7 : null,
      wineType: record.wineType,
      region,
      country: normalizeCountry(record.country) ?? 'FR',
      classification: record.classification ?? null,
      metadata: record.metadata ?? {},
    };
  }

  private async insertPending(pending: { row: NewWine; record: WineRecord }[]): Promise<void> {
    if (pending.length === 0) return;
    const inserted = await this.store.insertWines(pending.map((p) => p.row));
    const bySlug = new Map(inserted.map((row) => [row.slug, row.id]));
    for (const { row, record } of pending) {
      const id = bySlug.get(row.slug);
      if (!id) {
        this.skip('vin_deja_present');
        continue;
      }
      this.report.winesCreated += 1;
      this.matcher.add({
        wineId: id,
        name: row.name,
        slug: row.slug,
        producerId: row.producerId,
        producerName: record.producer.name,
        lwin7: row.lwin7,
        classification: row.classification,
        aliases: [],
        vintages: [],
      });
    }
  }

  /**
   * Produits à code-barres d'une base de référence ouverte (Open Prices /
   * Open Food Facts, ODbL) : rattachement par code-barres, puis par nom
   * exact ou par inclusion des mots distinctifs d'une cuvée du même
   * producteur ; à défaut création producteur + cuvée, uniquement pour un
   * vin / champagne avéré par ses catégories, avec une marque, un type et
   * une origine établis. Le code-barres est conservé dans
   * `wines.metadata.barcodes`. Renvoie les refus par code-barres.
   */
  async upsertBarcodeProducts(products: BarcodeProductRecord[]): Promise<Map<string, string>> {
    await this.load();
    const refused = new Map<string, string>();
    const refuse = (barcode: string, reason: string) => {
      refused.set(barcode, reason);
      this.skip(reason);
    };
    const seen = new Set<string>();
    for (const product of products) {
      const barcode = normalizeBarcode(product.barcode);
      if (!barcode) {
        this.skip('code_barres_invalide');
        continue;
      }
      if (seen.has(barcode)) continue;
      seen.add(barcode);
      if (this.matcher.byBarcodeCode(barcode)) continue;

      const classification = classifyBarcodeProduct(product.categories, product.productName);
      if (classification.isExcluded) {
        refuse(barcode, 'spiritueux');
        continue;
      }
      if (!classification.isWine) {
        refuse(barcode, 'hors_perimetre');
        continue;
      }
      if (!classification.wineType) {
        refuse(barcode, 'type_de_vin_inconnu');
        continue;
      }
      const brand = brandFromProduct(product.brand);
      if (!brand) {
        refuse(barcode, 'marque_absente');
        continue;
      }
      const wineType = classification.wineType;
      const origin = originFromCategories(product.categories, wineType, this.appellationRows);

      // Cuvée déjà connue : nom exact, ou mots distinctifs d'une cuvée du même producteur.
      const existingProducer = this.findProducerForBrand(brand);
      const producerName = existingProducer?.name ?? brand;
      const name = wineNameFromProduct(producerName, product.productName, brand);
      let match = await this.matcher.match({ wineName: name, producer: producerName }, { fuzzy: false });
      match ??= await this.matcher.match({ wineName: product.productName, producer: producerName }, { fuzzy: false });
      let wineId = match?.wineId ?? null;
      if (!wineId && existingProducer) {
        const candidate = containedCandidate(producerName, [product.productName, name], this.matcher.entriesOfProducer(existingProducer.id));
        wineId = candidate?.wineId ?? null;
      }
      if (wineId) {
        const entry = this.matcher.entry(wineId);
        const barcodes = [...new Set([...(entry?.barcodes ?? []), barcode])];
        await this.store.updateWine(wineId, { barcodes });
        this.matcher.addBarcode(wineId, barcode);
        this.report.winesUpdated += 1;
        continue;
      }

      if (!origin.country) {
        refuse(barcode, 'origine_inconnue');
        continue;
      }
      const producer =
        existingProducer ??
        (await this.resolveProducer({ name: brand, region: origin.region, country: origin.country }, true));
      if (!producer) {
        refuse(barcode, 'producteur_invalide');
        continue;
      }
      const slug = this.uniqueSlug(name, [producer.name, barcode]);
      this.wineSlugs.add(slug);
      const row: NewWine = {
        producerId: producer.id,
        appellationId: origin.appellation?.id ?? null,
        name,
        slug,
        lwin7: null,
        wineType,
        region: wineType === 'champagne' ? 'Champagne' : origin.region,
        country: origin.country,
        classification: null,
        metadata: {
          barcodes: [barcode],
          source: product.source,
          // Libellés publiés, pour l'audit du nom construit.
          sourceProductName: product.productName.slice(0, 200),
          sourceBrand: brand,
        },
      };
      const [inserted] = await this.store.insertWines([row]);
      if (!inserted) {
        refuse(barcode, 'vin_deja_present');
        continue;
      }
      this.report.winesCreated += 1;
      this.matcher.add({
        wineId: inserted.id,
        name: row.name,
        slug: row.slug,
        producerId: row.producerId,
        producerName: producer.name,
        lwin7: null,
        classification: null,
        aliases: [],
        barcodes: [barcode],
        vintages: [],
      });
    }
    return refused;
  }

  /**
   * Création d'un vin depuis une ligne d'import administrateur / flux
   * licencié portant un producteur et un type : jamais depuis une annonce.
   */
  async createFromObservation(input: {
    wineName: string;
    producer: string;
    wineType: WineTypeCode;
    region?: string | null;
    country?: string | null;
  }): Promise<string | null> {
    await this.load();
    const region = input.wineType === 'champagne' ? 'Champagne' : regionFromText(input.region, normalizeCountry(input.country));
    await this.upsertWines(
      [
        {
          name: input.wineName,
          producer: { name: input.producer, region, country: input.country ?? undefined },
          wineType: input.wineType,
          region,
          country: normalizeCountry(input.country) ?? 'FR',
        },
      ],
      true,
    );
    const match = await this.matcher.match({ wineName: input.wineName, producer: input.producer }, { fuzzy: false });
    return match?.wineId ?? null;
  }
}
