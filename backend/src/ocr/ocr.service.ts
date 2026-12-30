import { MarketValuationService } from '../market/market-valuation.service';
import { apiError } from '../common/api-errors';
import { say } from '../common/lang';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { MetricsService } from '../metrics/metrics.service';
import axios from 'axios';
import sharp from 'sharp';
import { createWorker, PSM } from 'tesseract.js';
import { mentionRequiresVintage, ScanData, ScanEngine, ScanFormat, ScanOutcome, ScanResult, ScanValuation, Region, QualityTier, REGIONS } from '../shared/types';
import { regionLabel } from '../shared/regions';
import { regionFromText } from '../market-data/normalize';
import { referentielIndex } from '../shared/label-recognition';
import { getMarketDataServices } from '../market-data/create-services';
import type { BarcodeLookupResult } from '../market-data/contract';
import { OpenFoodFactsClient } from '../market-data/connectors/open-food-facts';
import { decodeBarcode } from './barcode';
import { EMPTY_BARCODE_INDEX, LocalBarcodeIndex, StoreBarcodeIndex } from './barcode-index';
import { BarcodeWine, Identification, identifyWine } from './scan-decision';
import { pendingScanValuation, toScanValuation } from './scan-valuation';
import { recordPilotEvents, valuationEvent } from '../common/pilot-events';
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
  volumeForFormat,
  splitLines,
} from './label-parsing';
import { normalizeScanImage, ScanImageError } from './scan-image';
import { SPANISH_VOCABULARY_VERSION } from './spanish-vocabulary';
import { configuredOcrEngine, readWithPpOcr } from './ppocr-engine';
import { prepareTessdata } from './tessdata-integrity';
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

/** Jeton d'injection de l'index local des codes-barres (tests). */
export const OCR_BARCODE_INDEX = 'OCR_BARCODE_INDEX';

@Injectable()
export class OcrService {
  constructor(
    private readonly market: MarketValuationService,
    // Absent en mode embarqué (Vercel), où le service est construit sans Nest.
    @Optional() private readonly metrics?: MetricsService,
    // Identification par code-barres ; désactivée dans les tests (aucun réseau)
    // et avec OCR_BARCODE_LOOKUP=0.
    @Optional() private readonly openFoodFacts?: OpenFoodFactsClient,
    // Index local des codes-barres (référentiel du marché), avant Open Food Facts.
    @Optional() @Inject(OCR_BARCODE_INDEX) private readonly barcodeIndex?: LocalBarcodeIndex,
  ) {}

  private defaultBarcodeIndex: LocalBarcodeIndex | null = null;

  /** Index injecté, sinon celui du stockage de marché (aucun dans les tests). */
  private localBarcodeIndex(): LocalBarcodeIndex {
    if (this.barcodeIndex) return this.barcodeIndex;
    if (process.env.NODE_ENV === 'test') return EMPTY_BARCODE_INDEX;
    this.defaultBarcodeIndex ??= new StoreBarcodeIndex(() => {
      const services = getMarketDataServices();
      return services.mode === 'aucun' ? null : services.store;
    });
    return this.defaultBarcodeIndex;
  }

  private barcodeClient(): OpenFoodFactsClient | null {
    if (this.openFoodFacts) return this.openFoodFacts;
    if (process.env.NODE_ENV === 'test' || process.env.OCR_BARCODE_LOOKUP === '0') return null;
    return new OpenFoodFactsClient();
  }

  /**
   * Code-barres de la photo : index local d'abord (aucun réseau), puis fiche
   * Open Food Facts ; `null` si aucun code lisible.
   */
  private async identifyByBarcode(
    imageBuffer: Buffer,
  ): Promise<{ code: string; wine: BarcodeWine | null; product: BarcodeLookupResult | null } | null> {
    const code = await decodeBarcode(imageBuffer).catch(() => null);
    if (!code) return null;
    const wine = await this.localBarcodeIndex().lookup(code).catch(() => null);
    if (wine) return { code, wine, product: null };
    const client = this.barcodeClient();
    if (!client) return { code, wine: null, product: null };
    try {
      const product = await client.lookupBarcode(code);
      return { code, wine: null, product: product.found ? product : null };
    } catch (error) {
      console.warn('⚠️ Open Food Facts indisponible pour le code-barres', code, error instanceof Error ? error.message : String(error));
      return { code, wine: null, product: null };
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
    if (!Buffer.isBuffer(input)) throw apiError('image-illisible');
    // Normalisation dès réception (#208) : orientation appliquée, EXIF/GPS et
    // toutes les métadonnées retirés avant l'OCR, le code-barres et Ollama.
    const image = await normalizeScanImage(input).catch((error: unknown) => {
      // Cause prévue pour l'utilisateur (HEIC illisible, photo trop grande), sinon message générique.
      throw error instanceof ScanImageError ? error.toApiError() : apiError('image-illisible');
    });

    // Le code-barres est lu en parallèle de l'OCR : index local d'abord, puis
    // Open Food Facts.
    const barcodePromise = this.identifyByBarcode(image);
    const { text: rawText, engine } = await this.readLabelText(image);

    const modelExtraction = engine && this.ollamaEnabled ? await this.extractStructuredDataWithOllama(rawText) : null;

    const barcode = await barcodePromise;
    const product = barcode?.product ?? null;
    const lines = splitLines(rawText);
    const ocrAppellation = detectAppellation(lines);
    const readAppellation = ocrAppellation || (product ? this.appellationFromProduct(product) : null) || modelExtraction?.detectedAppellation || null;

    // Identification sur l'index du référentiel et décision (#209).
    const identification = identifyWine({
      text: rawText,
      appellation: readAppellation,
      producerLine: detectProducerLine(lines, ocrAppellation) || modelExtraction?.detectedDomain || product?.brand || null,
      barcode: barcode?.code ?? null,
      barcodeWine: barcode?.wine ?? null,
      product: product ? { name: product.name, brand: product.brand } : null,
      outOfScope: product?.isSpirit ?? false,
      engine,
    });
    const { wine, decision } = identification;

    const domain = identification.displayName || 'Domaine Inconnu';
    const agingMention = detectAgingMention(lines);
    // Millésime ancré sur « Cosecha / Añada / Vendimia » : il prime sur le modèle.
    const vintage = detectVintage(rawText) ?? modelExtraction?.detectedVintage ?? null;
    const appellation = wine?.appellation || readAppellation || 'Inconnu';
    const quality = modelExtraction?.detectedQuality || detectQuality(lines);
    // Appellation lue mais absente du dictionnaire (« Rioja Alavesa ») : indices de région (#197).
    const region =
      wine?.region ||
      modelExtraction?.detectedRegion ||
      appellationInfo(appellation)?.region ||
      regionFromText(appellation === 'Inconnu' ? null : appellation);
    const format = this.scanFormat(rawText, product);

    const scanData: ScanData = {
      rawText,
      engine,
      decision,
      wineId: identification.confirmed && wine ? wine.wineId : null,
      producer: identification.producer,
      candidates: identification.candidates,
      confidence: this.calculateConfidence(decision.outcome, vintage, appellation, quality),
      detectedDomain: domain,
      detectedVintage: vintage,
      detectedAppellation: appellation,
      detectedRegion: region,
      detectedQuality: quality,
      agingMention,
      originLevel: detectOriginLevel(lines, appellation === 'Inconnu' ? null : appellation),
      // Crianza, Reserva, Gran Reserva sans millésime lisible : le vin est
      // millésimé (RD 1363/2011, art. 23, cf. #208) — à saisir, jamais NV.
      // Joven et Roble n'imposent pas de millésime.
      vintageRequired: mentionRequiresVintage(agingMention) && vintage === null,
      format,
      vocabularyVersion: SPANISH_VOCABULARY_VERSION,
      scannedAt: new Date().toISOString(),
      barcode: barcode?.code ?? null,
      identifiedBy: barcode?.wine || product ? 'code-barres' : 'etiquette',
      productName: product?.name ?? barcode?.wine?.name ?? null,
      // Spiritueux reconnu par le code-barres ou lu sur l'étiquette (#255).
      outOfScope: identification.outOfScope,
    };

    const valuation = await this.scanValuation(scanData, identification, format);
    await recordPilotEvents(['scan', scanData.identifiedBy === 'code-barres' ? 'lecture_code_barres' : 'lecture_etiquette', valuationEvent(valuation)]);
    return { scanData, valuation };
  }

  /**
   * Cote jointe au scan : seulement pour une cuvée confirmée et un millésime
   * lu. Sinon aucune cote, la raison seule : l'utilisateur choisit la cuvée
   * ou saisit le millésime, puis la cote est demandée par l'identifiant du
   * vin (`quoteWine`). Jamais de recherche par le seul nom du producteur
   * (« Vega Sicilia » donnait l'Único).
   */
  private async scanValuation(scanData: ScanData, identification: Identification, format: ScanFormat | null): Promise<ScanValuation> {
    const { agingMention } = scanData;
    const { wine, confirmed, decision, candidates } = identification;
    if (!confirmed || !wine) {
      if (decision.outcome === "s'abstenir") {
        return pendingScanValuation({ code: 'scan.non-identifiee', params: {} }, say("Aucune cote : la bouteille n'est pas identifiée.", 'Sin cotización: la botella no está identificada.'), format);
      }
      if (candidates.length > 1) {
        return pendingScanValuation({ code: 'scan.cuvee-a-choisir', params: { candidats: candidates.length } }, say("Choisissez la cuvée : aucune cote n'est calculée avant votre choix.", 'Elige la cuvée: no se calcula ninguna cotización antes de tu elección.'), format);
      }
      if (candidates.length === 1) {
        return pendingScanValuation({ code: 'scan.cuvee-a-verifier', params: {} }, say('Vérifiez la cuvée proposée : la cote sera calculée après votre validation.', 'Verifica la cuvée propuesta: la cotización se calculará tras tu validación.'), format);
      }
      return pendingScanValuation({ code: 'scan.vin-absent', params: {} }, say("Vin absent du référentiel : aucune cote n'est disponible.", 'Vino ausente del catálogo de referencias: no hay cotización disponible.'), format);
    }
    if (scanData.detectedVintage === null) {
      return pendingScanValuation(
        { code: 'scan.millesime-a-saisir', params: { mention: mentionRequiresVintage(agingMention) ? agingMention! : null } },
        mentionRequiresVintage(agingMention)
          ? say(
              `Mention « ${agingMention} » sans millésime lisible : saisissez le millésime pour obtenir la cote (un vin ${agingMention!.toLowerCase()} n'est jamais non millésimé).`,
              `Mención «${agingMention}» sin añada legible: introduce la añada para obtener la cotización (un vino ${agingMention!.toLowerCase()} siempre tiene añada).`,
            )
          : say("Millésime non lu : saisissez-le (ou « NV ») pour obtenir la cote.", 'Añada no leída: introdúcela (o «NV») para obtener la cotización.'),
        format,
        wine.wineId,
      );
    }
    return this.valuationFor(wine, String(scanData.detectedVintage), format);
  }

  /** Cote d'un vin du référentiel, par son nom canonique (correspondance exacte des sources). */
  private async valuationFor(wine: { wineId: string; name: string }, millesime: string, format: Pick<ScanFormat, 'format' | 'volumeMl'> | null): Promise<ScanValuation> {
    // Cote uniquement adossée aux ventes conclues : sans comparables suffisants,
    // « données insuffisantes » et aucun chiffre (pas de barème de repli).
    const market = await this.market.estimate({ nom: wine.name, millesime });
    return { ...toScanValuation(market, format), wineId: wine.wineId };
  }

  /**
   * Cote d'une cuvée choisie ou validée après le scan, par l'identifiant du
   * vin (slug du référentiel ou d'un vin connu par code-barres), le millésime
   * et le format.
   */
  async quoteWine(wineId: string, millesime: string, format?: string | null): Promise<ScanValuation> {
    if (!/^(\d{4}|NV)$/.test(millesime)) throw apiError('millesime-invalide');
    let volumeMl: number | null = null;
    if (format) {
      volumeMl = volumeForFormat(format);
      if (volumeMl === null) throw apiError('format-inconnu', { format });
    }
    const wine = referentielIndex().wines.get(wineId) ?? (await this.localBarcodeIndex().findWine(wineId));
    if (!wine) throw apiError('vin-absent-du-referentiel', { vin: wineId });
    const valuation = await this.valuationFor(wine, millesime, format && volumeMl !== null ? { format, volumeMl } : null);
    await recordPilotEvents([valuationEvent(valuation)]);
    return valuation;
  }

  /** Contenance : étiquette d'abord, sinon fiche Open Food Facts du code-barres. */
  private scanFormat(rawText: string, product: BarcodeLookupResult | null): ScanFormat | null {
    const read = detectFormat(rawText);
    if (read) return { format: read.format, volumeMl: read.volumeMl, source: 'etiquette' };
    if (product?.volumeMl) return { format: formatForVolume(product.volumeMl), volumeMl: product.volumeMl, source: 'code-barres' };
    return null;
  }

  /**
   * Texte de l'étiquette : modèle Ollama explicitement configuré, sinon
   * PP-OCR si `OCR_ENGINE=ppocr`, sinon (ou en cas d'échec) Tesseract.
   * `engine` est null si aucun moteur n'a pu lire.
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
    if (configuredOcrEngine() === 'ppocr') {
      try {
        const text = await readWithPpOcr(image);
        if (text !== null) {
          console.log(`📄 PP-OCR (${text.length} caractères)`);
          return { text, engine: 'ppocr' };
        }
        console.warn('⚠️ PP-OCR indisponible, repli sur Tesseract');
      } catch (error) {
        console.warn('⚠️ PP-OCR a échoué, repli sur Tesseract :', error instanceof Error ? error.message : String(error));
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
    // Modèles distants : téléchargés et comparés à l'empreinte officielle avant usage.
    const models = await prepareTessdata(langs, tessdata);
    if (models.available === 'non') {
      console.error(`❌ Tesseract indisponible : ${models.reason}`);
      return null;
    }
    const metadata = await sharp(image).metadata();
    const worker = await createWorker(langs.join('+'), 1, {
      langPath: models.langPath,
      ...(models.cachePath ? { cachePath: models.cachePath } : {}),
      gzip: models.gzip,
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
- detectedRegion: one of ${REGIONS.join(', ')}
- detectedQuality: one of Grand Cru Classe, Grand Cru, Premier Cru, 1er Cru, Village, Regional, Inconnu

Rules:
- Be conservative and literal.
- If a field is unknown, use null for detectedVintage and "Inconnu" for quality.
- If appellation is unknown, use "Inconnu".
- If region is unknown, use "Autre".
- Spanish wines: detectedRegion is the region of the DO (Rioja Alavesa or Rioja Alta → Rioja, D.O. Ribera del Duero → RiberaDelDuero); a Spanish DO not listed → EspagneAutre, never Autre.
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
    const aliases: Record<string, Region> = {
      'rhone valley': 'Rhone',
      other: 'Autre',
      inconnu: 'Autre',
      unknown: 'Autre',
    };

    return (
      REGIONS.find((region) => region.toLowerCase() === normalized || regionLabel(region).toLowerCase() === normalized) ??
      aliases[normalized]
    );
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

  /**
   * Repère d'affichage historique (0-98), conservé pour compatibilité :
   * dérivé de la décision, ce n'est pas une probabilité. La décision et sa
   * raison (`scanData.decision`) font foi.
   */
  private calculateConfidence(outcome: ScanOutcome, vintage: number | null, appellation: string, quality: QualityTier): number {
    if (outcome === "s'abstenir") return 0;
    let score = outcome === 'confirmer' ? 55 : 30;
    if (vintage !== null) score += 20;
    if (appellation !== 'Inconnu') score += 15;
    if (quality !== 'Inconnu') score += 8;
    return Math.min(score, 98);
  }
}
