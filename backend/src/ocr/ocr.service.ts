import { MarketValuationService } from '../market/market-valuation.service';
import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { MetricsService } from '../metrics/metrics.service';
import axios from 'axios';
import sharp from 'sharp';
import { createWorker, PSM } from 'tesseract.js';
import { ScanData, ScanEngine, ScanFormat, ScanResult, Region, QualityTier } from '../shared/types';
import { KNOWN_DOMAINS } from '../shared/wine-database';
import { recognizeKnownWine } from '../shared/label-recognition';
import type { BarcodeLookupResult } from '../market-data/contract';
import { OpenFoodFactsClient } from '../market-data/connectors/open-food-facts';
import { decodeBarcode } from './barcode';
import { pendingScanValuation, toScanValuation } from './scan-valuation';
import {
  appellationInfo,
  detectAgingMention,
  detectAppellation,
  detectFormat,
  detectOriginLevel,
  detectProducerLine,
  detectQuality,
  detectVintage,
  formatForVolume,
  mergeOcrTexts,
  splitLines,
} from './label-parsing';
import { normalizeScanImage } from './scan-image';
import { SPANISH_VOCABULARY_VERSION } from './spanish-vocabulary';
import { ocrLangs, resolveTessdata } from './tesseract-config';

/**
 * Modèle Ollama du scan : uniquement s'il est explicitement configuré
 * (`OLLAMA_SCAN_MODEL`, sinon `OLLAMA_MODEL`). Aucun modèle par défaut : le
 * précédent (« kimi-k2.5:cloud ») a été retiré le 31/07/2026 (#208).
 */
export function configuredOllamaModel(env: Record<string, string | undefined> = process.env): string | null {
  return env.OLLAMA_SCAN_MODEL?.trim() || env.OLLAMA_MODEL?.trim() || null;
}

/** Passes Tesseract : le haut de l'étiquette (nom, appellation) puis l'étiquette entière. */
const OCR_PASSES: { crop: 'haut' | 'entier'; width: number; psm: PSM }[] = [
  { crop: 'haut', width: 1600, psm: PSM.SINGLE_BLOCK },
  { crop: 'haut', width: 1600, psm: PSM.AUTO },
  { crop: 'haut', width: 1600, psm: PSM.SPARSE_TEXT },
  { crop: 'entier', width: 1600, psm: PSM.AUTO },
  { crop: 'entier', width: 1600, psm: PSM.SINGLE_BLOCK },
  { crop: 'entier', width: 2800, psm: PSM.AUTO },
];

@Injectable()
export class OcrService {
  constructor(
    private readonly market: MarketValuationService,
    // Absent en mode embarqué (Vercel), où le service est construit sans Nest.
    @Optional() private readonly metrics?: MetricsService,
    // Identification par code-barres ; désactivée dans les tests (aucun réseau)
    // et avec OCR_BARCODE_LOOKUP=0.
    @Optional() private readonly openFoodFacts?: OpenFoodFactsClient,
  ) {}

  private barcodeClient(): OpenFoodFactsClient | null {
    if (this.openFoodFacts) return this.openFoodFacts;
    if (process.env.NODE_ENV === 'test' || process.env.OCR_BARCODE_LOOKUP === '0') return null;
    return new OpenFoodFactsClient();
  }

  /** Code-barres de la photo puis fiche Open Food Facts ; `null` si absent ou injoignable. */
  private async identifyByBarcode(imageBuffer: Buffer): Promise<{ code: string; product: BarcodeLookupResult | null } | null> {
    const code = await decodeBarcode(imageBuffer).catch(() => null);
    if (!code) return null;
    const client = this.barcodeClient();
    if (!client) return { code, product: null };
    try {
      const product = await client.lookupBarcode(code);
      return { code, product: product.found ? product : null };
    } catch (error) {
      console.warn('⚠️ Open Food Facts indisponible pour le code-barres', code, error instanceof Error ? error.message : String(error));
      return { code, product: null };
    }
  }

  /** Appellation d'une fiche Open Food Facts (catégorie « fr:saint-joseph », « es:rioja » ou nom du produit). */
  private appellationFromProduct(product: BarcodeLookupResult): string | null {
    for (const tag of product.categories) {
      const label = tag.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ');
      const known = appellationInfo(label);
      if (known) return known.name;
    }
    return product.name ? detectAppellation([product.name]) : null;
  }

  private readonly ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
  private readonly ollamaModel = configuredOllamaModel();
  // Jamais d'appel Ollama sans modèle explicite. En serverless (Vercel), pas
  // d'Ollama local : il faut aussi une URL Ollama configurée.
  private readonly ollamaEnabled = !!this.ollamaModel && (!!process.env.OLLAMA_URL || !process.env.VERCEL);

  async scanLabel(input: Buffer): Promise<ScanResult> {
    if (!Buffer.isBuffer(input)) throw new BadRequestException('Image invalide');
    // Normalisation dès réception (#208) : orientation appliquée, EXIF/GPS et
    // toutes les métadonnées retirés avant l'OCR, le code-barres et Ollama.
    const image = await normalizeScanImage(input).catch(() => {
      throw new BadRequestException('Image illisible ou format non supporté');
    });

    // Le code-barres est lu en parallèle de l'OCR : il identifie la bouteille
    // de façon fiable quand Open Food Facts la connaît.
    const barcodePromise = this.identifyByBarcode(image);
    const { text: rawText, engine } = await this.readLabelText(image);

    const modelExtraction = engine && this.ollamaEnabled ? await this.extractStructuredDataWithOllama(rawText) : null;

    // Reconnaissance des vins connus, insensible aux accents et tolérante aux
    // erreurs OCR : une étiquette « CHÂTEAU MARGAUX » (ou mal lue « CHATEAV
    // MARGAVX ») est ramenée au domaine canonique du référentiel.
    const recognized = recognizeKnownWine(rawText);
    const barcode = await barcodePromise;
    const product = barcode?.product ?? null;
    const lines = splitLines(rawText);
    const ocrAppellation = detectAppellation(lines);

    const domain =
      recognized?.domain ||
      product?.brand ||
      modelExtraction?.detectedDomain ||
      detectProducerLine(lines, ocrAppellation) ||
      'Domaine Inconnu';
    const agingMention = detectAgingMention(lines);
    // Millésime ancré sur « Cosecha / Añada / Vendimia » : il prime sur le modèle.
    const vintage = detectVintage(rawText) ?? modelExtraction?.detectedVintage ?? null;
    const appellation =
      recognized?.appellation ||
      (product ? this.appellationFromProduct(product) : null) ||
      modelExtraction?.detectedAppellation ||
      ocrAppellation ||
      'Inconnu';
    const quality = modelExtraction?.detectedQuality || detectQuality(lines);
    const region = recognized?.region || modelExtraction?.detectedRegion || this.detectRegion(domain, appellation);
    const confidence = Math.min(98, this.calculateConfidence(domain, vintage, appellation, quality) + (product ? 15 : 0));
    const format = this.scanFormat(rawText, product);

    const scanData: ScanData = {
      rawText,
      engine,
      confidence,
      detectedDomain: domain,
      detectedVintage: vintage,
      detectedAppellation: appellation,
      detectedRegion: region,
      detectedQuality: quality,
      agingMention,
      originLevel: detectOriginLevel(lines, appellation === 'Inconnu' ? null : appellation),
      // Mention de vieillissement sans millésime lisible : le vin est
      // millésimé (RD 1363/2011, art. 23, cf. #208) — à saisir, jamais NV.
      vintageRequired: !!agingMention && vintage === null,
      format,
      vocabularyVersion: SPANISH_VOCABULARY_VERSION,
      scannedAt: new Date().toISOString(),
      barcode: barcode?.code ?? null,
      identifiedBy: product ? 'code-barres' : 'etiquette',
      productName: product?.name ?? null,
      outOfScope: product?.isSpirit ?? false,
    };

    if (agingMention && scanData.vintageRequired) {
      return {
        scanData,
        valuation: pendingScanValuation(
          `Mention « ${agingMention} » sans millésime lisible : saisissez le millésime pour obtenir la cote (un vin ${agingMention.toLowerCase()} n'est jamais non millésimé).`,
          format,
        ),
      };
    }

    // Cote uniquement adossée aux ventes conclues : sans comparables suffisants,
    // « données insuffisantes » et aucun chiffre (pas de barème de repli).
    const market = await this.market.estimate({ nom: domain, millesime: vintage ? String(vintage) : 'NV', appellation, detectedQuality: quality });
    return { scanData, valuation: toScanValuation(market, format) };
  }

  /** Contenance : étiquette d'abord, sinon fiche Open Food Facts du code-barres. */
  private scanFormat(rawText: string, product: BarcodeLookupResult | null): ScanFormat | null {
    const read = detectFormat(rawText);
    if (read) return { format: read.format, volumeMl: read.volumeMl, source: 'etiquette' };
    if (product?.volumeMl) return { format: formatForVolume(product.volumeMl), volumeMl: product.volumeMl, source: 'code-barres' };
    return null;
  }

  /**
   * Texte de l'étiquette : modèle Ollama explicitement configuré, sinon (ou
   * en cas d'échec) Tesseract. `engine` est null si aucun moteur n'a pu lire.
   */
  protected async readLabelText(image: Buffer): Promise<{ text: string; engine: ScanEngine | null }> {
    if (this.ollamaEnabled) {
      try {
        console.log(`🔍 Lecture de l'étiquette par Ollama (${this.ollamaModel})`);
        const text = await this.extractTextWithOllama(image);
        if (this.isOllamaImageRejection(text)) {
          throw new Error(`Configured Ollama model did not process the image: ${text}`);
        }
        return { text, engine: `ollama:${this.ollamaModel}` };
      } catch (error) {
        // Seules les erreurs d'appel (connexion, délai, HTTP) comptent : une image refusée
        // ou illisible par le modèle n'est pas une panne de la dépendance.
        if (axios.isAxiosError(error)) this.metrics?.recordDependencyFailure('ollama', 'scan');
        console.warn('⚠️ Ollama unavailable, falling back to Tesseract OCR:', error instanceof Error ? error.message : String(error));
      }
    }
    try {
      const text = await this.readWithTesseract(image);
      return text === null ? { text: '', engine: null } : { text, engine: 'tesseract' };
    } catch (error) {
      console.warn('⚠️ Tesseract failed:', error instanceof Error ? error.message : String(error));
      return { text: '', engine: null };
    }
  }

  /**
   * Plusieurs passes Tesseract, toutes conservées puis fusionnées : la
   * meilleure lecture du nom (souvent calligraphié en haut) et celle du texte
   * courant ne viennent pas de la même passe. Null si les modèles des
   * langues `OCR_LANGS` sont indisponibles (jamais téléchargés en silence en
   * production).
   */
  protected async readWithTesseract(image: Buffer): Promise<string | null> {
    const langs = ocrLangs();
    const tessdata = resolveTessdata(langs);
    if (tessdata.available === 'non') {
      console.error(`❌ Tesseract indisponible : ${tessdata.reason}`);
      return null;
    }
    const metadata = await sharp(image).metadata();
    const worker = await createWorker(langs.join('+'), 1, {
      langPath: tessdata.langPath,
      ...(tessdata.cachePath ? { cachePath: tessdata.cachePath } : {}),
      gzip: tessdata.gzip,
      logger: () => {},
      errorHandler: () => {},
    });

    const texts: string[] = [];
    try {
      for (const pass of OCR_PASSES) {
        let pipeline = sharp(image);
        if (pass.crop === 'haut' && metadata.width && metadata.height) {
          pipeline = pipeline.extract({ left: 0, top: 0, width: metadata.width, height: Math.max(1, Math.round(metadata.height * 0.35)) });
        }
        const buffer = await pipeline.resize({ width: pass.width, withoutEnlargement: false }).grayscale().normalise().png().toBuffer();
        await worker.setParameters({ tessedit_pageseg_mode: pass.psm });
        const { data } = await worker.recognize(buffer);
        texts.push(data.text.trim());
      }
    } finally {
      await worker.terminate();
    }
    const text = mergeOcrTexts(texts);
    console.log(`📄 Tesseract ${langs.join('+')} (${text.length} caractères)`);
    return text;
  }

  private async extractTextWithOllama(imageBuffer: Buffer): Promise<string> {
    const base64Image = imageBuffer.toString('base64');
    const prompt = `You are analyzing a wine bottle label.

Transcribe only the text that is actually visible on the bottle label.
Return plain text only.
Keep line breaks when they help readability.
Do not invent or infer missing words.
If a word is unreadable, omit it instead of guessing.`;

    return this.generateWithOllama({
      prompt,
      images: [base64Image],
      temperature: 0.1,
      timeout: 120000,
    });
  }

  private async extractStructuredDataWithOllama(rawText: string): Promise<{
    detectedDomain?: string;
    detectedVintage?: number | null;
    detectedAppellation?: string;
    detectedRegion?: Region;
    detectedQuality?: QualityTier;
  } | null> {
    if (!rawText.trim()) {
      return null;
    }

    try {
      const prompt = `You are a wine bottle label extraction assistant.

Given the OCR text below, return a strict JSON object with these exact keys:
- detectedDomain: string
- detectedVintage: number or null
- detectedAppellation: string
- detectedRegion: one of Bordeaux, Bourgogne, Champagne, Rhone, Loire, Alsace, Languedoc, Provence, Autre
- detectedQuality: one of Grand Cru Classe, Grand Cru, Premier Cru, 1er Cru, Village, Regional, Inconnu

Rules:
- Be conservative and literal.
- If a field is unknown, use null for detectedVintage and "Inconnu" for quality.
- If appellation is unknown, use "Inconnu".
- If region is unknown, use "Autre".
- Return JSON only.

OCR text:
${rawText}`;

      const responseText = await this.generateWithOllama({
        prompt,
        temperature: 0.1,
        timeout: 45000,
        format: 'json',
      });
      const parsed = this.parseStructuredOllamaResponse(responseText);

      return {
        detectedDomain: this.normalizeDetectedDomain(parsed.detectedDomain),
        detectedVintage: this.normalizeDetectedVintage(parsed.detectedVintage),
        detectedAppellation: this.normalizeDetectedAppellation(parsed.detectedAppellation),
        detectedRegion: this.normalizeDetectedRegion(parsed.detectedRegion),
        detectedQuality: this.normalizeDetectedQuality(parsed.detectedQuality),
      };
    } catch (error) {
      if (axios.isAxiosError(error)) this.metrics?.recordDependencyFailure('ollama', 'extract');
      console.warn(
        '⚠️ Ollama structured extraction failed, falling back to local parsing:',
        error instanceof Error ? error.message : String(error),
      );
      return null;
    }
  }

  private async generateWithOllama(options: {
    prompt: string;
    images?: string[];
    temperature: number;
    timeout: number;
    format?: 'json';
  }): Promise<string> {
    const response = await axios.post(
      `${this.ollamaUrl}/api/generate`,
      {
        model: this.ollamaModel,
        prompt: options.prompt,
        images: options.images,
        stream: false,
        temperature: options.temperature,
        format: options.format,
      },
      { timeout: options.timeout },
    );

    return String(response.data.response || '').trim();
  }

  private isOllamaImageRejection(rawText: string): boolean {
    const normalized = rawText.trim().toLowerCase();

    if (!normalized) {
      return true;
    }

    return [
      "don't see an image",
      'do not see an image',
      "can't see an image",
      'cannot see an image',
      'no text is visible',
      'no visible text',
      'image attached',
      'upload a photo',
      'upload a picture',
      'please upload',
      'no image was provided',
      'no image provided',
    ].some((marker) => normalized.includes(marker));
  }

  private parseStructuredOllamaResponse(responseText: string): Record<string, unknown> {
    const trimmed = responseText.trim();
    const withoutCodeFence = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');

    try {
      return JSON.parse(withoutCodeFence) as Record<string, unknown>;
    } catch {
      const firstBrace = withoutCodeFence.indexOf('{');
      const lastBrace = withoutCodeFence.lastIndexOf('}');

      if (firstBrace >= 0 && lastBrace > firstBrace) {
        return JSON.parse(withoutCodeFence.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
      }

      throw new Error(`Invalid JSON response from Ollama: ${responseText}`);
    }
  }

  private normalizeDetectedDomain(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    if (!trimmed || trimmed.toLowerCase() === 'unknown') return undefined;
    return trimmed.slice(0, 80);
  }

  private normalizeDetectedVintage(value: unknown): number | null | undefined {
    if (value === null) return null;
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isInteger(parsed)) return undefined;
    if (parsed < 1950 || parsed > 2035) return undefined;
    return parsed;
  }

  private normalizeDetectedAppellation(value: unknown): string | undefined {
    if (typeof value !== 'string') return undefined;
    const trimmed = value.trim();
    return trimmed ? trimmed : undefined;
  }

  private normalizeDetectedRegion(value: unknown): Region | undefined {
    if (typeof value !== 'string') return undefined;

    const normalized = value.trim().toLowerCase();
    const regionMap: Record<string, Region> = {
      bordeaux: 'Bordeaux',
      bourgogne: 'Bourgogne',
      champagne: 'Champagne',
      rhone: 'Rhone',
      'rhone valley': 'Rhone',
      loire: 'Loire',
      alsace: 'Alsace',
      languedoc: 'Languedoc',
      provence: 'Provence',
      autre: 'Autre',
      other: 'Autre',
      inconnu: 'Autre',
      unknown: 'Autre',
    };

    return regionMap[normalized];
  }

  private normalizeDetectedQuality(value: unknown): QualityTier | undefined {
    if (typeof value !== 'string') return undefined;

    const normalized = value.trim().toLowerCase();
    const qualityMap: Record<string, QualityTier> = {
      'grand cru classe': 'Grand Cru Classe',
      'grand cru classee': 'Grand Cru Classe',
      'grand cru': 'Grand Cru',
      'premier cru': 'Premier Cru',
      '1er cru': '1er Cru',
      village: 'Village',
      regional: 'Regional',
      inconnu: 'Inconnu',
      unknown: 'Inconnu',
    };

    return qualityMap[normalized];
  }

  private detectRegion(domain: string, appellation: string): Region {
    const knownDomain = Object.entries(KNOWN_DOMAINS).find(
      ([name]) => name.toLowerCase() === domain.toLowerCase(),
    );
    if (knownDomain) return knownDomain[1].region;
    return appellationInfo(appellation)?.region ?? 'Autre';
  }

  private calculateConfidence(
    domain: string,
    vintage: number | null,
    appellation: string,
    quality: QualityTier,
  ): number {
    let score = 20;
    if (domain !== 'Domaine Inconnu') score += 25;
    if (Object.keys(KNOWN_DOMAINS).some((d) => d.toLowerCase() === domain.toLowerCase())) score += 10;
    if (vintage !== null) score += 20;
    if (appellation !== 'Inconnu') score += 15;
    if (quality !== 'Inconnu') score += 10;
    return Math.min(score, 98);
  }
}
