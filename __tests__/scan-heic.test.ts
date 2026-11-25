// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { BadRequestException } from "@nestjs/common";
import {
  HEIC_UNREADABLE_MESSAGE,
  isHeif,
  normalizeScanImage,
  ScanImageError,
} from "@/backend/src/ocr/scan-image";
import { ocrWithText, stubMarket } from "@/backend/src/ocr/testing/ocr-stubs";

// Lecture du code-barres simulée (aucun code sur cette étiquette) : ce test porte sur le décodage HEIC.
vi.mock("@/backend/src/ocr/barcode", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/backend/src/ocr/barcode")>()),
  decodeBarcode: vi.fn(async () => null),
}));

/**
 * Photo HEIC encodée en HEVC (x265 via libheif), le codec des photos iPhone
 * « Haute efficacité » : étiquette de Rioja 900 × 1200 (#255).
 */
const HEIC = readFileSync(join(process.cwd(), "__tests__/fixtures/scan/etiquette-rioja.heic"));

// libheif en WebAssembly : quelques centaines de millisecondes par décodage, davantage quand toute la suite tourne.
describe("photos HEIC (#255)", { timeout: 20_000 }, () => {
  it("le fichier de test est un vrai HEIC en HEVC, que sharp seul ne sait pas décoder", async () => {
    expect(isHeif(HEIC)).toBe(true);
    const metadata = await sharp(HEIC).metadata();
    expect(metadata).toMatchObject({ format: "heif", compression: "hevc", width: 900, height: 1200 });
    await expect(sharp(HEIC).jpeg().toBuffer()).rejects.toThrow(/HEVC/);
  });

  it("est converti en JPEG sans métadonnée, aux dimensions d'origine", async () => {
    const jpeg = await normalizeScanImage(HEIC);
    const metadata = await sharp(jpeg).metadata();
    expect(metadata).toMatchObject({ format: "jpeg", width: 900, height: 1200 });
    expect(metadata.exif).toBeUndefined();
    expect(metadata.icc).toBeUndefined();
    // L'étiquette claire reste claire : les pixels ont bien été décodés.
    const { channels } = await sharp(jpeg).stats();
    expect(channels[0].mean).toBeGreaterThan(150);
  });

  it("passe par le scan comme un JPEG", async () => {
    const { market } = stubMarket();
    const { scanData } = await ocrWithText(market, "BODEGAS EJEMPLO\nRIOJA\nCOSECHA 2015").scanLabel(HEIC);
    expect(scanData.detectedVintage).toBe(2015);
  });

  it("un HEIC abîmé donne un message en français qui explique quoi faire", async () => {
    const broken = HEIC.subarray(0, 400);
    expect(isHeif(broken)).toBe(true);
    await expect(normalizeScanImage(broken)).rejects.toThrow(ScanImageError);
    await expect(normalizeScanImage(broken)).rejects.toThrow(HEIC_UNREADABLE_MESSAGE);
    const { market } = stubMarket();
    const error = await ocrWithText(market, "").scanLabel(broken).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).message).toContain("«\u00a0Le plus compatible\u00a0»");
  });

  it("ne prend pas un JPEG ou un fichier quelconque pour un HEIC", async () => {
    const jpeg = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } }).jpeg().toBuffer();
    expect(isHeif(jpeg)).toBe(false);
    expect(isHeif(Buffer.from("pas une image"))).toBe(false);
    await expect(normalizeScanImage(Buffer.from("pas une image"))).rejects.not.toThrow(ScanImageError);
  });
});
