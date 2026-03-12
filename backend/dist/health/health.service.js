"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HealthService = void 0;
const common_1 = require("@nestjs/common");
const axios_1 = __importDefault(require("axios"));
let HealthService = class HealthService {
    constructor() {
        this.ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
        this.ollamaModel = process.env.OLLAMA_SCAN_MODEL || process.env.OLLAMA_MODEL || 'kimi-k2.5:cloud';
    }
    async checkOllama() {
        try {
            const response = await axios_1.default.get(`${this.ollamaUrl}/api/tags`, { timeout: 5000 });
            const models = response.data.models || [];
            const configuredModel = models.find((model) => model.name === this.ollamaModel);
            return {
                healthy: true,
                message: configuredModel
                    ? `Ollama is running with ${models.length} model(s). Scan model ${this.ollamaModel} is available.`
                    : `Ollama is running with ${models.length} model(s). Scan model ${this.ollamaModel} is not installed locally.`,
                model: this.ollamaModel,
            };
        }
        catch (error) {
            return {
                healthy: false,
                message: `Ollama is not responding. Make sure Ollama server is running on ${this.ollamaUrl}. Configured scan model: ${this.ollamaModel}. Run: ollama serve`,
                model: this.ollamaModel,
            };
        }
    }
    async getStatus() {
        const ollamaStatus = await this.checkOllama();
        return {
            status: 'ok',
            timestamp: new Date().toISOString(),
            ollama: ollamaStatus,
        };
    }
};
exports.HealthService = HealthService;
exports.HealthService = HealthService = __decorate([
    (0, common_1.Injectable)()
], HealthService);
//# sourceMappingURL=health.service.js.map