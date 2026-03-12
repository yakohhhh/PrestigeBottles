"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ScanAndAddModule = void 0;
const common_1 = require("@nestjs/common");
const scan_and_add_controller_1 = require("./scan-and-add.controller");
const scan_and_add_service_1 = require("./scan-and-add.service");
const ocr_module_1 = require("../ocr/ocr.module");
const bottles_module_1 = require("../bottles/bottles.module");
let ScanAndAddModule = class ScanAndAddModule {
};
exports.ScanAndAddModule = ScanAndAddModule;
exports.ScanAndAddModule = ScanAndAddModule = __decorate([
    (0, common_1.Module)({
        imports: [ocr_module_1.OcrModule, bottles_module_1.BottlesModule],
        controllers: [scan_and_add_controller_1.ScanAndAddController],
        providers: [scan_and_add_service_1.ScanAndAddService],
    })
], ScanAndAddModule);
//# sourceMappingURL=scan-and-add.module.js.map