import { OcrService } from './ocr.service';
export declare class OcrController {
    private readonly ocrService;
    constructor(ocrService: OcrService);
    scan(file: Express.Multer.File): Promise<{
        success: boolean;
        message: string;
        scanResult: import("../shared/types").ScanResult;
        timestamp: string;
    }>;
}
