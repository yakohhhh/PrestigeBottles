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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ScanAndAddController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const scan_and_add_service_1 = require("./scan-and-add.service");
let ScanAndAddController = class ScanAndAddController {
    constructor(scanAndAddService) {
        this.scanAndAddService = scanAndAddService;
    }
    async scanAndAdd(file, quantiteStr) {
        if (!file) {
            throw new common_1.BadRequestException('Un fichier image est requis (champ: image)');
        }
        const quantite = quantiteStr ? parseInt(quantiteStr, 10) : 1;
        return this.scanAndAddService.scanAndAddBottle(file.buffer, quantite);
    }
};
exports.ScanAndAddController = ScanAndAddController;
__decorate([
    (0, common_1.Post)(),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('image')),
    __param(0, (0, common_1.UploadedFile)()),
    __param(1, (0, common_1.Query)('quantite')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ScanAndAddController.prototype, "scanAndAdd", null);
exports.ScanAndAddController = ScanAndAddController = __decorate([
    (0, common_1.Controller)('api/scan-and-add'),
    __metadata("design:paramtypes", [scan_and_add_service_1.ScanAndAddService])
], ScanAndAddController);
//# sourceMappingURL=scan-and-add.controller.js.map