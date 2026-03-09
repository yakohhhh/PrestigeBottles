import { Injectable } from '@nestjs/common';
import * as path from 'path';
import axios from 'axios';
import * as sharpLib from 'sharp';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const sharp: typeof import('sharp') = (sharpLib as any).default ?? sharpLib;
import { createWorker } from 'tesseract.js';
import { ScanData, ScanResult, Region, QualityTier } from '../shared/types';
import {
  APPELLATIONS,
  KNOWN_DOMAINS,
  DOMAIN_KEYWORDS,
  QUALITY_KEYWORDS,
} from '../shared/wine-database';
import { estimateValue } from '../shared/valuation';

@Injectable()
export class OcrService {
  private ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
  private ollamaModel = process.env.OLLAMA_MODEL || 'glm-4.7-flash';

  async scanLabel(imageBuffer: Buffer): Promise<ScanResult> {
    let rawText = '';

    try {
      if (!Buffer.isBuffer(imageBuffer)) {
        throw new Error('Invalid image buffer');
      }

      console.log(`🔍 Using Ollama model: ${this.ollamaModel}`);

      // Encoder l'image en base64
      const base64Image = imageBuffer.toString('base64');

      // Prompt amélioré pour la reconnaissance des bouteilles
      const prompt = `You are a wine expert. Analyze this wine bottle image carefully and extract EXACTLY what you can see on the label.

Extract and return ONLY the following information in a structured format:
- WINE NAME / CHÂTEAU / DOMAIN: What is the name of the producer?
- VINTAGE YEAR: What year is shown on the bottle? (format: YYYY or unknown)
- APPELLATION: What region/appellation is written? (e.g., Bordeaux, Champagne, etc.)
- WINE TYPE: Is it red, white, rosé, sparkling?
- QUALITY INDICATORS: Any mentions of "Grand Cru", "Premier Cru", "AOC", "Cuvée"?
- ALCOHOL %: If visible, what is the alcohol percentage?

Be very literal - only report what you actually see on the label. If you cannot read something clearly, say "not visible" or "unreadable".`;

      const response = await axios.post(
        `${this.ollamaUrl}/api/generate`,
        {
          model: this.ollamaModel,
          prompt,
          images: [base64Image],
          stream: false,
          temperature: 0.3, // Lower temperature for more precise results
        },
        { timeout: 120000 }
      );

      rawText = (response.data.response || '').trim();
      console.log('📄 OCR Result from Ollama:', rawText);
    } catch (error) {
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

        const langPath = path.join(__dirname, '..', '..');
        console.log(`📁 langPath: ${langPath}`);

        const worker = await (createWorker as any)('eng+fra', 1, {
          langPath,
          logger: () => {},
          errorHandler: () => {},
        });

        // Try each version and each PSM mode, keep the best result
        const psmModes = ['3', '6', '11']; // auto, uniform block, sparse text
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

    const domain = this.detectDomain(rawText);
    const vintage = this.detectVintage(rawText);
    const appellation = this.detectAppellation(rawText);
    const quality = this.detectQuality(rawText);
    const region = this.detectRegion(domain, appellation);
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
    return { scanData, valuation };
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
