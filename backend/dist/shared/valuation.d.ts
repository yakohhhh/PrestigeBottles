import { ScanData, ValuationResult, MarketTrend } from './types';
export declare function estimateValue(scanData: ScanData): ValuationResult;
export declare function trendToPercent(trend: MarketTrend, vintage: number | null): number;
