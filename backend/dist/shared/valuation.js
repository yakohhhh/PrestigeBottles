"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.estimateValue = estimateValue;
exports.trendToPercent = trendToPercent;
const wine_database_1 = require("./wine-database");
function getQualityMultiplier(quality) {
    switch (quality) {
        case 'Grand Cru Classe': return 3.5;
        case 'Grand Cru': return 2.5;
        case 'Premier Cru': return 2.0;
        case '1er Cru': return 1.8;
        case 'Village': return 1.2;
        default: return 1.0;
    }
}
function getVintageMultiplier(vintage) {
    if (!vintage)
        return 1.0;
    if (wine_database_1.EXCEPTIONAL_VINTAGES[vintage])
        return wine_database_1.EXCEPTIONAL_VINTAGES[vintage];
    if (wine_database_1.WEAK_VINTAGES.includes(vintage))
        return 0.6;
    const age = new Date().getFullYear() - vintage;
    if (age > 30)
        return 1.8;
    if (age > 20)
        return 1.4;
    if (age > 10)
        return 1.2;
    return 1.0;
}
function seededRandom(seed) {
    let h = 0;
    for (let i = 0; i < seed.length; i++) {
        h = ((h << 5) - h + seed.charCodeAt(i)) | 0;
    }
    return ((h & 0x7fffffff) % 1000) / 1000;
}
function determineTrend(vintage, quality) {
    if (!vintage)
        return 'stable';
    const age = new Date().getFullYear() - vintage;
    if (quality === 'Grand Cru Classe' || quality === 'Grand Cru') {
        if (age >= 5 && age <= 15)
            return 'up';
        if (age > 30)
            return 'stable';
    }
    if (wine_database_1.EXCEPTIONAL_VINTAGES[vintage])
        return 'up';
    if (wine_database_1.WEAK_VINTAGES.includes(vintage))
        return 'down';
    if (age < 3)
        return 'stable';
    return 'stable';
}
function calculateLiquidity(region, vintage, quality) {
    let base = 50;
    const regionBonus = {
        'Bordeaux': 20, 'Bourgogne': 18, 'Champagne': 22, 'Rhone': 12,
        'Loire': 8, 'Alsace': 6, 'Provence': 10, 'Languedoc': 5,
    };
    base += regionBonus[region] || 0;
    if (quality === 'Grand Cru Classe' || quality === 'Grand Cru')
        base += 10;
    if (quality === 'Premier Cru')
        base += 5;
    if (vintage && wine_database_1.EXCEPTIONAL_VINTAGES[vintage])
        base += 10;
    const seed = `${region}-${vintage}-${quality}-liq`;
    base += Math.round((seededRandom(seed) - 0.5) * 10);
    return Math.max(15, Math.min(98, base));
}
function estimateValue(scanData) {
    const { detectedDomain, detectedVintage, detectedAppellation, detectedQuality, confidence: ocrConf } = scanData;
    const seed = `${detectedDomain}-${detectedVintage}-${detectedAppellation}`;
    let basePrice;
    const knownDomain = Object.entries(wine_database_1.KNOWN_DOMAINS).find(([name]) => name.toLowerCase() === detectedDomain.toLowerCase());
    if (knownDomain) {
        basePrice = knownDomain[1].base;
    }
    else if (wine_database_1.APPELLATIONS[detectedAppellation]) {
        basePrice = wine_database_1.APPELLATIONS[detectedAppellation].base;
    }
    else {
        basePrice = 15 + seededRandom(seed) * 30;
    }
    const vintageMultiplier = getVintageMultiplier(detectedVintage);
    const qualityMultiplier = getQualityMultiplier(detectedQuality);
    const rawMid = basePrice * vintageMultiplier * qualityMultiplier;
    const noise = (seededRandom(seed + 'noise') - 0.5) * 0.2 * rawMid;
    const estimatedMid = Math.round(rawMid + noise);
    const estimatedLow = Math.round(estimatedMid * 0.82);
    const estimatedHigh = Math.round(estimatedMid * 1.18);
    const appellationData = wine_database_1.APPELLATIONS[detectedAppellation];
    const region = knownDomain ? knownDomain[1].region : (appellationData?.region || 'Autre');
    const liquidityScore = calculateLiquidity(region, detectedVintage, detectedQuality);
    const marketTrend = determineTrend(detectedVintage, detectedQuality);
    const valuationConfidence = Math.round(ocrConf * 0.5 +
        (knownDomain ? 30 : appellationData ? 20 : 5) +
        (detectedVintage ? 15 : 0) +
        seededRandom(seed + 'conf') * 5);
    return {
        estimatedLow,
        estimatedHigh,
        estimatedMid,
        liquidityScore,
        marketTrend,
        confidence: Math.min(valuationConfidence, 97),
    };
}
function trendToPercent(trend, vintage) {
    const seed = `trend-${trend}-${vintage}`;
    const r = seededRandom(seed);
    if (trend === 'up')
        return parseFloat((5 + r * 15).toFixed(1));
    if (trend === 'down')
        return parseFloat((-1 - r * 8).toFixed(1));
    return parseFloat((0.5 + r * 3).toFixed(1));
}
//# sourceMappingURL=valuation.js.map