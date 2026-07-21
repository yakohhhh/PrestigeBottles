import { Injectable } from '@nestjs/common';
import { OcrService } from '../ocr/ocr.service';
import { BottlesService } from '../bottles/bottles.service';
import { Bottle, ScanResult } from '../shared/types';
import { trendToPercent } from '../shared/valuation';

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
    // Step 1: OCR + valuation via OcrService
    const scanResult = await this.ocrService.scanLabel(imageBuffer);
    const { scanData, valuation } = scanResult;

    const tendance = trendToPercent(valuation.marketTrend, scanData.detectedVintage);

    // Step 2: Create bottle from scan results
    const bottle = await this.bottlesService.createBottle({
      nom: scanData.detectedDomain,
      appellation:
        scanData.detectedAppellation !== 'Inconnu'
          ? scanData.detectedAppellation
          : scanData.detectedDomain,
      region: scanData.detectedRegion,
      millesime: scanData.detectedVintage ? String(scanData.detectedVintage) : 'NV',
      quantite,
      valeurUnitaire: valuation.estimatedMid,
      confiance: valuation.confidence,
      liquidite: valuation.liquidityScore,
      tendance12m: tendance,
    });

    return { bottle, scanResult };
  }
}
