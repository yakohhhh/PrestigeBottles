import { QualityTier, Region } from './types';
interface AppellationData {
    base: number;
    tier: 1 | 2 | 3;
    region: Region;
}
export declare const APPELLATIONS: Record<string, AppellationData>;
export declare const EXCEPTIONAL_VINTAGES: Record<number, number>;
export declare const WEAK_VINTAGES: number[];
export declare const DOMAIN_KEYWORDS: string[];
export declare const QUALITY_KEYWORDS: Record<string, QualityTier>;
interface KnownDomain {
    appellation: string;
    base: number;
    region: Region;
}
export declare const KNOWN_DOMAINS: Record<string, KnownDomain>;
export {};
