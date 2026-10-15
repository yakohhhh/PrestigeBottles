import { MarketValuationService } from '../market/market-valuation.service';
import { Injectable, Optional } from '@nestjs/common';
import { MetricsService } from '../metrics/metrics.service';
import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';
import sharp from 'sharp';
import { createWorker, PSM } from 'tesseract.js';
import { ScanData, ScanResult, Region, QualityTier } from '../shared/types';
import {
  APPELLATIONS,
  KNOWN_DOMAINS,
  DOMAIN_KEYWORDS,
  QUALITY_KEYWORDS,
} from '../shared/wine-database';
import { recognizeAppellation, recognizeKnownWine } from '../shared/label-recognition';
import { estimateValue } from '../shared/valuation';

/** Données d'entraînement Tesseract embarquées quand disponibles, CDN sinon
 * (environnements serverless comme Vercel où les fichiers ne sont pas déployés). */
function resolveLangPath(): string {
  const configured = process.env.TESSDATA_PATH?.trim();
  if (configured) return configured;
  const localDir = path.join(__dirname, '..', '..');
  if (fs.existsSync(path.join(localDir, 'eng.traineddata'))) {
    return localDir;
  }
  return 'https://tessdata.projectnaptha.com/4.0.0';
}

@Injectable()
export class OcrService {
  constructor(
    private readonly market: MarketValuationService,
    // Absent en mode embarqué (Vercel), où le service est construit sans Nest.
    @Optional() private readonly metrics?: MetricsService,
  ) {}
  private readonly ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
  private readonly ollamaModel =
    process.env.OLLAMA_SCAN_MODEL || process.env.OLLAMA_MODEL || 'kimi-k2.5:cloud';
  // En serverless (Vercel), pas d'Ollama local : on va directement à Tesseract
  // sauf si une URL Ollama est explicitement configurée.
  private readonly ollamaEnabled = !!process.env.OLLAMA_URL || !process.env.VERCEL;

  async scanLabel(imageBuffer: Buffer): Promise<ScanResult> {
    let rawText = '';

    try {
      if (!Buffer.isBuffer(imageBuffer)) {
        throw new Error('Invalid image buffer');
      }
      if (!this.ollamaEnabled) {
        throw new Error('Ollama disabled in this environment');
      }

      console.log(`🔍 Using Ollama model: ${this.ollamaModel}`);

      rawText = await this.extractTextWithOllama(imageBuffer);
      if (this.isOllamaImageRejection(rawText)) {
        throw new Error(`Configured Ollama model did not process the image: ${rawText}`);
      }
      console.log('📄 OCR Result from Ollama:', rawText);
    } catch (error) {
      // Seules les erreurs d'appel (connexion, délai, HTTP) comptent : une image refusée
      // ou illisible par le modèle n'est pas une panne de la dépendance.
      if (axios.isAxiosError(error)) this.metrics?.recordDependencyFailure('ollama', 'scan');
      console.warn('⚠️ Ollama unavailable, falling back to Tesseract OCR:', error instanceof Error ? error.message : String(error));
      try {
        console.log(`🖼️ Raw buffer: ${imageBuffer.length} bytes, header: ${imageBuffer.slice(0, 4).toString('hex')}`);

        // Prepare multiple versions of the image to maximise OCR chances
        const versions: Buffer[] = [];

        try {
          // Version 1: upscale + grayscale + normalise (standard)
          versions.push(
            await sharp(imageBuffer)
              .resize({ width: 2800, withoutEnlargement: false })
              .grayscale()
              .normalise()
              .png()
              .toBuffer()
          );
          // Version 2: upscale + grayscale + threshold (binarize for clean labels)
          versions.push(
            await sharp(imageBuffer)
              .resize({ width: 2800, withoutEnlargement: false })
              .grayscale()
              .threshold(140)
              .png()
              .toBuffer()
          );
          // Version 3: original converted to high-res PNG, no other processing
          versions.push(
            await sharp(imageBuffer)
              .resize({ width: 2000, withoutEnlargement: false })
              .png()
              .toBuffer()
          );
          console.log(`🔧 Prepared ${versions.length} image versions`);
        } catch (sharpErr) {
          console.warn('⚠️ sharp failed, using raw buffer:', sharpErr instanceof Error ? sharpErr.message : String(sharpErr));
          versions.push(imageBuffer);
        }

        const langPath = resolveLangPath();
        console.log(`📁 langPath: ${langPath}`);

        const worker = await createWorker('eng+fra', 1, {
          langPath,
          logger: () => {},
          errorHandler: () => {},
        });

        // Try each version and each PSM mode, keep the best result
        const psmModes = [PSM.AUTO, PSM.SINGLE_BLOCK, PSM.SPARSE_TEXT]; // auto, uniform block, sparse text
        let bestText = '';

        for (const buf of versions) {
          for (const psm of psmModes) {
            await worker.setParameters({ tessedit_pageseg_mode: psm });
            const { data } = await worker.recognize(buf);
            const candidate = data.text.trim();
            if (candidate.length > bestText.length) {
              bestText = candidate;
            }
            if (bestText.length > 50) break; // good enough
          }
          if (bestText.length > 50) break;
        }

        await worker.terminate();
        rawText = bestText;
        console.log(`📄 Tesseract result (${rawText.length} chars):`, rawText.substring(0, 300));
      } catch (tessErr) {
        console.warn('⚠️ Tesseract also failed:', tessErr instanceof Error ? tessErr.message : String(tessErr));
        rawText = '';
      }
    }

    const modelExtraction = this.ollamaEnabled
      ? await this.extractStructuredDataWithOllama(rawText)
      : null;

    // Reconnaissance des vins connus, insensible aux accents et tolérante aux
    // erreurs OCR : une étiquette « CHÂTEAU MARGAUX » (ou mal lue « CHATEAV
    // MARGAVX ») est ramenée au domaine canonique du référentiel.
    const recognized = recognizeKnownWine(rawText);

    const domain = recognized?.domain || modelExtraction?.detectedDomain || this.detectDomain(rawText);
    const vintage = modelExtraction?.detectedVintage ?? this.detectVintage(rawText);
    const appellation =
      recognized?.appellation ||
      modelExtraction?.detectedAppellation ||
      recognizeAppellation(rawText) ||
      this.detectAppellation(rawText);
    const quality = modelExtraction?.detectedQuality || this.detectQuality(rawText);
    const region = recognized?.region || modelExtraction?.detectedRegion || this.detectRegion(domain, appellation);
    const confidence = this.calculateConfidence(domain, vintage, appellation, quality);

    const scanData: ScanData = {
      rawText,
      confidence,
      detectedDomain: domain,
      detectedVintage: vintage,
      detectedAppellation: appellation,
      detectedRegion: region,
      detectedQuality: quality,
      scannedAt: new Date().toISOString(),
    };

    const valuation = estimateValue(scanData);
    const market = await this.market.estimate({ nom: domain, millesime: vintage ? String(vintage) : 'NV', appellation, detectedQuality: quality });
    return { scanData, valuation: { ...valuation, estimatedLow: market.estimatedLow, estimatedMid: market.estimatedMid, estimatedHigh: market.estimatedHigh } };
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

  private detectVintage(text: string): number | null {
    const match = text.match(/\b(19[5-9]\d|20[0-2]\d)\b/);
    return match ? parseInt(match[1], 10) : null;
  }

  private detectDomain(text: string): string {
    if (!text) return 'Domaine Inconnu';
    const normalized = text.toLowerCase();
    for (const domainName of Object.keys(KNOWN_DOMAINS)) {
      if (normalized.includes(domainName.toLowerCase())) {
        return domainName;
      }
    }
    for (const keyword of DOMAIN_KEYWORDS) {
      const regex = new RegExp(`(${keyword}[\\s\\w'-]+)`, 'i');
      const match = text.match(regex);
      if (match) {
        return match[1].trim().replace(/\n/g, ' ').substring(0, 40);
      }
    }
    const lines = text.split('\n').filter((l) => l.trim().length > 0);
    return lines[0]?.trim() || 'Domaine Inconnu';
  }

  private detectAppellation(text: string): string {
    if (!text) return 'Inconnu';
    const normalized = text.toLowerCase();
    const sorted = Object.keys(APPELLATIONS).sort((a, b) => b.length - a.length);
    for (const appName of sorted) {
      if (normalized.includes(appName.toLowerCase())) {
        return appName;
      }
    }
    return 'Inconnu';
  }

  private detectQuality(text: string): QualityTier {
    if (!text) return 'Inconnu';
    const normalized = text.toLowerCase();
    const sorted = Object.keys(QUALITY_KEYWORDS).sort((a, b) => b.length - a.length);
    for (const keyword of sorted) {
      if (normalized.includes(keyword.toLowerCase())) {
        return QUALITY_KEYWORDS[keyword];
      }
    }
    return 'Inconnu';
  }

  private detectRegion(domain: string, appellation: string): Region {
    const knownDomain = Object.entries(KNOWN_DOMAINS).find(
      ([name]) => name.toLowerCase() === domain.toLowerCase(),
    );
    if (knownDomain) return knownDomain[1].region;
    if (APPELLATIONS[appellation]) return APPELLATIONS[appellation].region;
    return 'Autre';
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
