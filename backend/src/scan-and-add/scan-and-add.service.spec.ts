import { describe, expect, it } from 'vitest';
import { BottlesService } from '../bottles/bottles.service';
import type { OcrService } from '../ocr/ocr.service';
import type { ScanResult } from '../shared/types';
import { ScanAndAddService } from './scan-and-add.service';

const scanResult = {
  scanData: {
    rawText: 'TERRE DE SCHISTES\nSaint-Joseph',
    confidence: 75,
    detectedDomain: 'Terres de Schistes',
    detectedVintage: null,
    detectedAppellation: 'Saint-Joseph',
    detectedRegion: 'Rhone',
    detectedQuality: 'Inconnu',
    scannedAt: '2026-10-19T07:24:44.730Z',
    barcode: '3760093623957',
    identifiedBy: 'code-barres',
  },
  valuation: {},
} as unknown as ScanResult;

describe('ScanAndAddService', () => {
  it('enregistre le code-barres lu au scan (revue PR #179)', async () => {
    const ocr = { scanLabel: async () => scanResult } as unknown as OcrService;
    const service = new ScanAndAddService(ocr, new BottlesService());
    const { bottle } = await service.scanAndAddBottle(Buffer.from('image'), 1, 'proprietaire-1', 45);
    expect(bottle).toMatchObject({ nom: 'Terres de Schistes', barcode: '3760093623957', valeurUnitaire: 45, millesime: 'NV' });
  });
});
