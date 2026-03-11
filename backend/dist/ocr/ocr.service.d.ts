import { ScanResult } from '../shared/types';
export declare class OcrService {
    private readonly ollamaUrl;
    private readonly ollamaModel;
    scanLabel(imageBuffer: Buffer): Promise<ScanResult>;
    private extractTextWithOllama;
    private extractStructuredDataWithOllama;
    private generateWithOllama;
    private isOllamaImageRejection;
    private parseStructuredOllamaResponse;
    private normalizeDetectedDomain;
    private normalizeDetectedVintage;
    private normalizeDetectedAppellation;
    private normalizeDetectedRegion;
    private normalizeDetectedQuality;
    private detectVintage;
    private detectDomain;
    private detectAppellation;
    private detectQuality;
    private detectRegion;
    private calculateConfidence;
}
