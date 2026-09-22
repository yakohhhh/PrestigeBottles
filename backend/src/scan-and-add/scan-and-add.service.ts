import { Injectable } from '@nestjs/common';
import { OcrService } from '../ocr/ocr.service';
import { BottlesService } from '../bottles/bottles.service';
import { MarketValuationService } from '../market/market-valuation.service';
import { Bottle, ScanResult } from '../shared/types';
import { trendToPercent } from '../shared/valuation';

@Injectable()
export class ScanAndAddService {
  constructor(
    private readonly ocrService: OcrService,
    private readonly bottlesService: BottlesService,
    private readonly marketValuation: MarketValuationService,
  ) {}

  async scanAndAddBottle(
    imageBuffer: Buffer,
    quantite: number,
    ownerId: string,
  ): Promise<{ bottle: Bottle; scanResult: ScanResult }> {
    // Step 1: OCR + valuation via OcrService
    const scanResult = await this.ocrService.scanLabel(imageBuffer);
    const { scanData, valuation } = scanResult;

    const millesime = scanData.detectedVintage ? String(scanData.detectedVintage) : 'NV';

    // Step 2 (#69) : valorisation adossée au marché réel quand des ventes
    // comparables existent ; sinon le barème heuristique déterministe.
    const market = await this.marketValuation.estimate({
      nom: scanData.detectedDomain,
      millesime,
      appellation: scanData.detectedAppellation,
      detectedQuality: scanData.detectedQuality,
    });
    const valeurUnitaire =
      market.basis === 'ventes-comparables' ? market.estimatedMid : valuation.estimatedMid;

    const tendance = trendToPercent(valuation.marketTrend, scanData.detectedVintage);

    // Step 3: Create bottle from scan results
    const bottle = await this.bottlesService.createBottle({
      nom: scanData.detectedDomain,
      appellation:
        scanData.detectedAppellation !== 'Inconnu'
          ? scanData.detectedAppellation
          : scanData.detectedDomain,
      region: scanData.detectedRegion,
      millesime,
      quantite,
      valeurUnitaire,
      confiance: valuation.confidence,
      liquidite: valuation.liquidityScore,
      tendance12m: tendance,
    }, ownerId);

    return { bottle, scanResult };
  }
}
