import { Injectable } from '@nestjs/common';
import { OcrService } from '../ocr/ocr.service';
import { BottlesService } from '../bottles/bottles.service';
import { Bottle, ScanResult } from '../shared/types';

@Injectable()
export class ScanAndAddService {
  constructor(
    private readonly ocrService: OcrService,
    private readonly bottlesService: BottlesService,
  ) {}

  /**
   * Scan puis ajout direct en cave. La bouteille est enregistrée avec la
   * valeur déclarée par le propriétaire (0 = non renseignée) : la cote de
   * marché éventuelle reste dans `scanResult.valuation` et n'est jamais
   * recopiée comme valeur en cave. Confiance, liquidité et tendance sont
   * inconnues à ce stade (0) plutôt qu'estimées par une heuristique.
   */
  async scanAndAddBottle(
    imageBuffer: Buffer,
    quantite: number,
    ownerId: string,
    valeurDeclaree = 0,
  ): Promise<{ bottle: Bottle; scanResult: ScanResult }> {
    const scanResult = await this.ocrService.scanLabel(imageBuffer);
    const { scanData } = scanResult;

    const millesime = scanData.detectedVintage ? String(scanData.detectedVintage) : 'NV';

    const bottle = await this.bottlesService.createBottle({
      nom: scanData.detectedDomain,
      appellation:
        scanData.detectedAppellation !== 'Inconnu'
          ? scanData.detectedAppellation
          : scanData.detectedDomain,
      region: scanData.detectedRegion,
      millesime,
      quantite,
      // Code-barres lu : la recherche de prix de la bouteille s'en sert ensuite.
      ...(scanData.barcode ? { barcode: scanData.barcode } : {}),
      valeurUnitaire: Math.max(0, valeurDeclaree),
      confiance: 0,
      liquidite: 0,
      tendance12m: 0,
    }, ownerId);

    return { bottle, scanResult };
  }
}
