import { OcrService } from '../ocr/ocr.service';
import { BottlesService } from '../bottles/bottles.service';
import { Bottle, ScanResult } from '../shared/types';
export declare class ScanAndAddService {
    private readonly ocrService;
    private readonly bottlesService;
    constructor(ocrService: OcrService, bottlesService: BottlesService);
    scanAndAddBottle(imageBuffer: Buffer, quantite?: number): Promise<{
        bottle: Bottle;
        scanResult: ScanResult;
    }>;
}
