import { Injectable } from '@nestjs/common';
import { OcrService } from '../ocr/ocr.service';
import { BottlesService } from '../bottles/bottles.service';
import { Bottle, ScanResult, ValuationResult } from '../shared/types';

@Injectable()
export class ScanAndAddService {
  constructor(
    private readonly ocrService: OcrService,
    private readonly bottlesService: BottlesService,
  ) {}

  async scanAndAddBottle(
    imageBuffer: Buffer,
    quantite: number = 1,
  ): Promise<{ bottle: Bottle; scanResult: ScanResult }> {
    // Étape 1: Scan OCR
    const scanData = await this.ocrService.scanLabel(imageBuffer);

    // Étape 2: Valorisation (simulation basée sur les données scannées)
    const valuation = this.estimateValuation(scanData);

    // Étape 3: Créer la bouteille
    const bottle = await this.bottlesService.createBottle({
      nom: scanData.detectedDomain,
      appellation: scanData.detectedAppellation,
      region: scanData.detectedRegion,
      millesime: scanData.detectedVintage?.toString() || 'Non détecté',
      quantite,
      valeurUnitaire: valuation.estimatedMid,
      confiance: scanData.confidence,
      liquidite: valuation.liquidityScore,
      tendance12m: this.calculateTrendScore(valuation.marketTrend),
    });

    return {
      bottle,
      scanResult: {
        scanData,
        valuation,
      },
    };
  }

  private estimateValuation(scanData): ValuationResult {
    // Valorisation basique selon la région et la qualité
    const qualityMultipliers = {
      'Grand Cru Classe': 3.5,
      'Grand Cru': 2.5,
      'Premier Cru': 2.0,
      '1er Cru': 1.8,
      Village: 1.2,
      Regional: 0.8,
      Inconnu: 0.5,
    };

    const regionMultipliers = {
      Bordeaux: 1.5,
      Bourgogne: 1.4,
      Champagne: 1.3,
      Rhone: 1.1,
      Loire: 1.0,
      Alsace: 0.9,
      Languedoc: 0.7,
      Provence: 0.8,
      Autre: 0.5,
    };

    const basePrice = 20;
    const qualityMult = qualityMultipliers[scanData.detectedQuality] || 0.5;
    const regionMult = regionMultipliers[scanData.detectedRegion] || 0.5;
    const estimatedMid = basePrice * qualityMult * regionMult;

    return {
      estimatedLow: estimatedMid * 0.7,
      estimatedHigh: estimatedMid * 1.5,
      estimatedMid,
      liquidityScore: scanData.confidence * 100,
      marketTrend: 'stable',
      confidence: scanData.confidence,
    };
  }

  private calculateTrendScore(trend: string): number {
    const trendMap = {
      up: 1,
      stable: 0,
      down: -1,
    };
    return trendMap[trend] || 0;
  }
}
