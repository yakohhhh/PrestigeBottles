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
exports.BottlesController = void 0;
const common_1 = require("@nestjs/common");
const bottles_service_1 = require("./bottles.service");
let BottlesController = class BottlesController {
    constructor(bottlesService) {
        this.bottlesService = bottlesService;
    }
    async createBottle(createBottleDto) {
        return this.bottlesService.createBottle(createBottleDto);
    }
    async getAllBottles() {
        return this.bottlesService.getAllBottles();
    }
    async getCellarStats() {
        return this.bottlesService.getCellarStats();
    }
    async getBottleById(id) {
        const bottle = await this.bottlesService.getBottleById(id);
        if (!bottle) {
            throw new common_1.NotFoundException(`Bottle with id ${id} not found`);
        }
        return bottle;
    }
    async updateBottle(id, updateBottleDto) {
        const updatedBottle = await this.bottlesService.updateBottle(id, updateBottleDto);
        if (!updatedBottle) {
            throw new common_1.NotFoundException(`Bottle with id ${id} not found`);
        }
        return updatedBottle;
    }
    async deleteBottle(id) {
        const deleted = await this.bottlesService.deleteBottle(id);
        if (!deleted) {
            throw new common_1.NotFoundException(`Bottle with id ${id} not found`);
        }
        return { message: `Bottle ${id} deleted successfully` };
    }
};
exports.BottlesController = BottlesController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], BottlesController.prototype, "createBottle", null);
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], BottlesController.prototype, "getAllBottles", null);
__decorate([
    (0, common_1.Get)('stats'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], BottlesController.prototype, "getCellarStats", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], BottlesController.prototype, "getBottleById", null);
__decorate([
    (0, common_1.Put)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], BottlesController.prototype, "updateBottle", null);
__decorate([
    (0, common_1.Delete)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], BottlesController.prototype, "deleteBottle", null);
exports.BottlesController = BottlesController = __decorate([
    (0, common_1.Controller)('api/bottles'),
    __metadata("design:paramtypes", [bottles_service_1.BottlesService])
], BottlesController);
//# sourceMappingURL=bottles.controller.js.map