"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BottlesModule = void 0;
const common_1 = require("@nestjs/common");
const bottles_controller_1 = require("./bottles.controller");
const bottles_service_1 = require("./bottles.service");
let BottlesModule = class BottlesModule {
};
exports.BottlesModule = BottlesModule;
exports.BottlesModule = BottlesModule = __decorate([
    (0, common_1.Module)({
        controllers: [bottles_controller_1.BottlesController],
        providers: [bottles_service_1.BottlesService],
        exports: [bottles_service_1.BottlesService],
    })
], BottlesModule);
//# sourceMappingURL=bottles.module.js.map