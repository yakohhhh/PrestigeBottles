"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OcrService = void 0;
const common_1 = require("@nestjs/common");
const path = __importStar(require("path"));
const axios_1 = __importDefault(require("axios"));
const sharpLib = __importStar(require("sharp"));
const sharp = sharpLib.default ?? sharpLib;
const tesseract_js_1 = require("tesseract.js");
const wine_database_1 = require("../shared/wine-database");
const valuation_1 = require("../shared/valuation");
let OcrService = class OcrService {
    constructor() {
        this.ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
        this.ollamaModel = process.env.OLLAMA_SCAN_MODEL || process.env.OLLAMA_MODEL || 'kimi-k2.5:cloud';
    }
    async scanLabel(imageBuffer) {
        let rawText = '';
        try {
            if (!Buffer.isBuffer(imageBuffer)) {
                throw new Error('Invalid image buffer');
            }
            console.log(`🔍 Using Ollama model: ${this.ollamaModel}`);
            rawText = await this.extractTextWithOllama(imageBuffer);
            if (this.isOllamaImageRejection(rawText)) {
                throw new Error(`Configured Ollama model did not process the image: ${rawText}`);
            }
            console.log('📄 OCR Result from Ollama:', rawText);
        }
        catch (error) {
            console.warn('⚠️ Ollama unavailable, falling back to Tesseract OCR:', error instanceof Error ? error.message : String(error));
            try {
                console.log(`🖼️ Raw buffer: ${imageBuffer.length} bytes, header: ${imageBuffer.slice(0, 4).toString('hex')}`);
                const versions = [];
                try {
                    versions.push(await sharp(imageBuffer)
                        .resize({ width: 2800, withoutEnlargement: false })
                        .grayscale()
                        .normalise()
                        .png()
                        .toBuffer());
                    versions.push(await sharp(imageBuffer)
                        .resize({ width: 2800, withoutEnlargement: false })
                        .grayscale()
                        .threshold(140)
                        .png()
                        .toBuffer());
                    versions.push(await sharp(imageBuffer)
                        .resize({ width: 2000, withoutEnlargement: false })
                        .png()
                        .toBuffer());
                    console.log(`🔧 Prepared ${versions.length} image versions`);
                }
                catch (sharpErr) {
                    console.warn('⚠️ sharp failed, using raw buffer:', sharpErr instanceof Error ? sharpErr.message : String(sharpErr));
                    versions.push(imageBuffer);
                }
                const langPath = path.join(__dirname, '..', '..');
                console.log(`📁 langPath: ${langPath}`);
                const worker = await tesseract_js_1.createWorker('eng+fra', 1, {
                    langPath,
                    logger: () => { },
                    errorHandler: () => { },
                });
                const psmModes = ['3', '6', '11'];
                let bestText = '';
                for (const buf of versions) {
                    for (const psm of psmModes) {
                        await worker.setParameters({ tessedit_pageseg_mode: psm });
                        const { data } = await worker.recognize(buf);
                        const candidate = data.text.trim();
                        if (candidate.length > bestText.length) {
                            bestText = candidate;
                        }
                        if (bestText.length > 50)
                            break;
                    }
                    if (bestText.length > 50)
                        break;
                }
                await worker.terminate();
                rawText = bestText;
                console.log(`📄 Tesseract result (${rawText.length} chars):`, rawText.substring(0, 300));
            }
            catch (tessErr) {
                console.warn('⚠️ Tesseract also failed:', tessErr instanceof Error ? tessErr.message : String(tessErr));
                rawText = '';
            }
        }
        const modelExtraction = await this.extractStructuredDataWithOllama(rawText);
        const domain = modelExtraction?.detectedDomain || this.detectDomain(rawText);
        const vintage = modelExtraction?.detectedVintage ?? this.detectVintage(rawText);
        const appellation = modelExtraction?.detectedAppellation || this.detectAppellation(rawText);
        const quality = modelExtraction?.detectedQuality || this.detectQuality(rawText);
        const region = modelExtraction?.detectedRegion || this.detectRegion(domain, appellation);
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
    async extractTextWithOllama(imageBuffer) {
        const base64Image = imageBuffer.toString('base64');
        const prompt = `You are analyzing a wine bottle label.

Transcribe only the text that is actually visible on the bottle label.
Return plain text only.
Keep line breaks when they help readability.
Do not invent or infer missing words.
If a word is unreadable, omit it instead of guessing.`;
        return this.generateWithOllama({
            prompt,
            images: [base64Image],
            temperature: 0.1,
            timeout: 120000,
        });
    }
    async extractStructuredDataWithOllama(rawText) {
        if (!rawText.trim()) {
            return null;
        }
        try {
            const prompt = `You are a wine bottle label extraction assistant.

Given the OCR text below, return a strict JSON object with these exact keys:
- detectedDomain: string
- detectedVintage: number or null
- detectedAppellation: string
- detectedRegion: one of Bordeaux, Bourgogne, Champagne, Rhone, Loire, Alsace, Languedoc, Provence, Autre
- detectedQuality: one of Grand Cru Classe, Grand Cru, Premier Cru, 1er Cru, Village, Regional, Inconnu

Rules:
- Be conservative and literal.
- If a field is unknown, use null for detectedVintage and "Inconnu" for quality.
- If appellation is unknown, use "Inconnu".
- If region is unknown, use "Autre".
- Return JSON only.

OCR text:
${rawText}`;
            const responseText = await this.generateWithOllama({
                prompt,
                temperature: 0.1,
                timeout: 45000,
                format: 'json',
            });
            const parsed = this.parseStructuredOllamaResponse(responseText);
            return {
                detectedDomain: this.normalizeDetectedDomain(parsed.detectedDomain),
                detectedVintage: this.normalizeDetectedVintage(parsed.detectedVintage),
                detectedAppellation: this.normalizeDetectedAppellation(parsed.detectedAppellation),
                detectedRegion: this.normalizeDetectedRegion(parsed.detectedRegion),
                detectedQuality: this.normalizeDetectedQuality(parsed.detectedQuality),
            };
        }
        catch (error) {
            console.warn('⚠️ Ollama structured extraction failed, falling back to local parsing:', error instanceof Error ? error.message : String(error));
            return null;
        }
    }
    async generateWithOllama(options) {
        const response = await axios_1.default.post(`${this.ollamaUrl}/api/generate`, {
            model: this.ollamaModel,
            prompt: options.prompt,
            images: options.images,
            stream: false,
            temperature: options.temperature,
            format: options.format,
        }, { timeout: options.timeout });
        return String(response.data.response || '').trim();
    }
    isOllamaImageRejection(rawText) {
        const normalized = rawText.trim().toLowerCase();
        if (!normalized) {
            return true;
        }
        return [
            "don't see an image",
            'do not see an image',
            "can't see an image",
            'cannot see an image',
            'no text is visible',
            'no visible text',
            'image attached',
            'upload a photo',
            'upload a picture',
            'please upload',
            'no image was provided',
            'no image provided',
        ].some((marker) => normalized.includes(marker));
    }
    parseStructuredOllamaResponse(responseText) {
        const trimmed = responseText.trim();
        const withoutCodeFence = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
        try {
            return JSON.parse(withoutCodeFence);
        }
        catch {
            const firstBrace = withoutCodeFence.indexOf('{');
            const lastBrace = withoutCodeFence.lastIndexOf('}');
            if (firstBrace >= 0 && lastBrace > firstBrace) {
                return JSON.parse(withoutCodeFence.slice(firstBrace, lastBrace + 1));
            }
            throw new Error(`Invalid JSON response from Ollama: ${responseText}`);
        }
    }
    normalizeDetectedDomain(value) {
        if (typeof value !== 'string')
            return undefined;
        const trimmed = value.trim();
        if (!trimmed || trimmed.toLowerCase() === 'unknown')
            return undefined;
        return trimmed.slice(0, 80);
    }
    normalizeDetectedVintage(value) {
        if (value === null)
            return null;
        const parsed = typeof value === 'number' ? value : Number(value);
        if (!Number.isInteger(parsed))
            return undefined;
        if (parsed < 1950 || parsed > 2035)
            return undefined;
        return parsed;
    }
    normalizeDetectedAppellation(value) {
        if (typeof value !== 'string')
            return undefined;
        const trimmed = value.trim();
        return trimmed ? trimmed : undefined;
    }
    normalizeDetectedRegion(value) {
        if (typeof value !== 'string')
            return undefined;
        const normalized = value.trim().toLowerCase();
        const regionMap = {
            bordeaux: 'Bordeaux',
            bourgogne: 'Bourgogne',
            champagne: 'Champagne',
            rhone: 'Rhone',
            'rhone valley': 'Rhone',
            loire: 'Loire',
            alsace: 'Alsace',
            languedoc: 'Languedoc',
            provence: 'Provence',
            autre: 'Autre',
            other: 'Autre',
            inconnu: 'Autre',
            unknown: 'Autre',
        };
        return regionMap[normalized];
    }
    normalizeDetectedQuality(value) {
        if (typeof value !== 'string')
            return undefined;
        const normalized = value.trim().toLowerCase();
        const qualityMap = {
            'grand cru classe': 'Grand Cru Classe',
            'grand cru classee': 'Grand Cru Classe',
            'grand cru': 'Grand Cru',
            'premier cru': 'Premier Cru',
            '1er cru': '1er Cru',
            village: 'Village',
            regional: 'Regional',
            inconnu: 'Inconnu',
            unknown: 'Inconnu',
        };
        return qualityMap[normalized];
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