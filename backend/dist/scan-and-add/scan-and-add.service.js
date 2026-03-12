"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ScanAndAddService = void 0;
const common_1 = require("@nestjs/common");
const ocr_service_1 = require("../ocr/ocr.service");
const bottles_service_1 = require("../bottles/bottles.service");
const valuation_1 = require("../shared/valuation");
let ScanAndAddService = class ScanAndAddService {
    constructor(ocrService, bottlesService) {
        this.ocrService = ocrService;
        this.bottlesService = bottlesService;
    }
    async scanAndAddBottle(imageBuffer, quantite = 1) {
        const scanResult = await this.ocrService.scanLabel(imageBuffer);
        const { scanData, valuation } = scanResult;
        const tendance = (0, valuation_1.trendToPercent)(valuation.marketTrend, scanData.detectedVintage);
        const bottle = await this.bottlesService.createBottle({
            nom: scanData.detectedDomain,
            appellation: scanData.detectedAppellation !== 'Inconnu'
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
};
exports.ScanAndAddService = ScanAndAddService;
exports.ScanAndAddService = ScanAndAddService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [ocr_service_1.OcrService,
        bottles_service_1.BottlesService])
], ScanAndAddService);
//# sourceMappingURL=scan-and-add.service.js.map