import { Injectable } from '@nestjs/common';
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
  async scanLabel(imageBuffer: Buffer): Promise<ScanResult> {
    let rawText = '';

    try {
      const worker = await createWorker('eng', 1, {
        logger: () => {},
      });
      const { data } = await worker.recognize(imageBuffer);
      rawText = data.text.trim();
      await worker.terminate();
    } catch {
      // If OCR fails, rawText stays empty - valuation will use defaults
      rawText = '';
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
    const match = text.match(/(19[5-9]\d|20[0-2]\d)/);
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
