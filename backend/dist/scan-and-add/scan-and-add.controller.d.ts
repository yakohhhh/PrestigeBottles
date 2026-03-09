import { ScanAndAddService } from './scan-and-add.service';
export declare class ScanAndAddController {
    private readonly scanAndAddService;
    constructor(scanAndAddService: ScanAndAddService);
    scanAndAdd(file: Express.Multer.File, quantiteStr?: string): Promise<{
        bottle: import("../shared/types").Bottle;
        scanResult: import("../shared/types").ScanResult;
    }>;
}
