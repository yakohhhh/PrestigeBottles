import { ScanResult } from '../shared/types';
export declare class OcrService {
    private ollamaUrl;
    private ollamaModel;
    scanLabel(imageBuffer: Buffer): Promise<ScanResult>;
    private detectVintage;
    private detectDomain;
    private detectAppellation;
    private detectQuality;
    private detectRegion;
    private calculateConfidence;
}
