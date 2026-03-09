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
exports.OcrService = void 0;
const common_1 = require("@nestjs/common");
const axios_1 = __importDefault(require("axios"));
const tesseract_js_1 = require("tesseract.js");
const wine_database_1 = require("../shared/wine-database");
const valuation_1 = require("../shared/valuation");
let OcrService = class OcrService {
    constructor() {
        this.ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
        this.ollamaModel = process.env.OLLAMA_MODEL || 'llava';
    }
    async scanLabel(imageBuffer) {
        let rawText = '';
        try {
            if (!Buffer.isBuffer(imageBuffer)) {
                throw new Error('Invalid image buffer');
            }
            console.log(`🔍 Using Ollama model: ${this.ollamaModel}`);
            const base64Image = imageBuffer.toString('base64');
            const prompt = `You are a wine expert. Analyze this wine bottle image carefully and extract EXACTLY what you can see on the label.

Extract and return ONLY the following information in a structured format:
- WINE NAME / CHÂTEAU / DOMAIN: What is the name of the producer?
- VINTAGE YEAR: What year is shown on the bottle? (format: YYYY or unknown)
- APPELLATION: What region/appellation is written? (e.g., Bordeaux, Champagne, etc.)
- WINE TYPE: Is it red, white, rosé, sparkling?
- QUALITY INDICATORS: Any mentions of "Grand Cru", "Premier Cru", "AOC", "Cuvée"?
- ALCOHOL %: If visible, what is the alcohol percentage?

Be very literal - only report what you actually see on the label. If you cannot read something clearly, say "not visible" or "unreadable".`;
            const response = await axios_1.default.post(`${this.ollamaUrl}/api/generate`, {
                model: this.ollamaModel,
                prompt,
                images: [base64Image],
                stream: false,
                temperature: 0.3,
            }, { timeout: 120000 });
            rawText = (response.data.response || '').trim();
            console.log('📄 OCR Result from Ollama:', rawText);
        }
        catch (error) {
            console.warn('⚠️ Ollama unavailable, falling back to Tesseract OCR:', error instanceof Error ? error.message : String(error));
            try {
                const worker = await (0, tesseract_js_1.createWorker)({ logger: () => { } });
                await worker.loadLanguage('eng');
                await worker.initialize('eng');
                const { data } = await worker.recognize(imageBuffer);
                rawText = data.text.trim();
                await worker.terminate();
                console.log('📄 Tesseract result:', rawText.substring(0, 100));
            }
            catch (tessErr) {
                console.warn('⚠️ Tesseract also failed:', tessErr instanceof Error ? tessErr.message : String(tessErr));
                rawText = '';
            }
        }
        const domain = this.detectDomain(rawText);
        const vintage = this.detectVintage(rawText);
        const appellation = this.detectAppellation(rawText);
        const quality = this.detectQuality(rawText);
        const region = this.detectRegion(domain, appellation);
        const confidence = this.calculateConfidence(domain, vintage, appellation, quality);
        const scanData = {
            rawText,
            confidence,
            detectedDomain: domain,
            detectedVintage: vintage,
            detectedAppellation: appellation,
            detectedRegion: region,
            detectedQuality: quality,
            scannedAt: new Date().toISOString(),
        };
        const valuation = (0, valuation_1.estimateValue)(scanData);
        return { scanData, valuation };
    }
    detectVintage(text) {
        const match = text.match(/\b(19[5-9]\d|20[0-2]\d)\b/);
        return match ? parseInt(match[1], 10) : null;
    }
    detectDomain(text) {
        if (!text)
            return 'Domaine Inconnu';
        const normalized = text.toLowerCase();
        for (const domainName of Object.keys(wine_database_1.KNOWN_DOMAINS)) {
            if (normalized.includes(domainName.toLowerCase())) {
                return domainName;
            }
        }
        for (const keyword of wine_database_1.DOMAIN_KEYWORDS) {
            const regex = new RegExp(`(${keyword}[\\s\\w'-]+)`, 'i');
            const match = text.match(regex);
            if (match) {
                return match[1].trim().replace(/\n/g, ' ').substring(0, 40);
            }
        }
        const lines = text.split('\n').filter((l) => l.trim().length > 0);
        return lines[0]?.trim() || 'Domaine Inconnu';
    }
    detectAppellation(text) {
        if (!text)
            return 'Inconnu';
        const normalized = text.toLowerCase();
        const sorted = Object.keys(wine_database_1.APPELLATIONS).sort((a, b) => b.length - a.length);
        for (const appName of sorted) {
            if (normalized.includes(appName.toLowerCase())) {
                return appName;
            }
        }
        return 'Inconnu';
    }
    detectQuality(text) {
        if (!text)
            return 'Inconnu';
        const normalized = text.toLowerCase();
        const sorted = Object.keys(wine_database_1.QUALITY_KEYWORDS).sort((a, b) => b.length - a.length);
        for (const keyword of sorted) {
            if (normalized.includes(keyword.toLowerCase())) {
                return wine_database_1.QUALITY_KEYWORDS[keyword];
            }
        }
        return 'Inconnu';
    }
    detectRegion(domain, appellation) {
        const knownDomain = Object.entries(wine_database_1.KNOWN_DOMAINS).find(([name]) => name.toLowerCase() === domain.toLowerCase());
        if (knownDomain)
            return knownDomain[1].region;
        if (wine_database_1.APPELLATIONS[appellation])
            return wine_database_1.APPELLATIONS[appellation].region;
        return 'Autre';
    }
    calculateConfidence(domain, vintage, appellation, quality) {
        let score = 20;
        if (domain !== 'Domaine Inconnu')
            score += 25;
        if (Object.keys(wine_database_1.KNOWN_DOMAINS).some((d) => d.toLowerCase() === domain.toLowerCase()))
            score += 10;
        if (vintage !== null)
            score += 20;
        if (appellation !== 'Inconnu')
            score += 15;
        if (quality !== 'Inconnu')
            score += 10;
        return Math.min(score, 98);
    }
};
exports.OcrService = OcrService;
exports.OcrService = OcrService = __decorate([
    (0, common_1.Injectable)()
], OcrService);
//# sourceMappingURL=ocr.service.js.map