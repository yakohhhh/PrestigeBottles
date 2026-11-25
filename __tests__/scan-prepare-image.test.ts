import { describe, expect, it, vi } from "vitest";
import {
  fitWithin,
  isAcceptedScanImage,
  isHeicFile,
  prepareScanImage,
  SCAN_MAX_DIMENSION,
  SCAN_TARGET_BYTES,
  SCAN_UPLOAD_MAX_BYTES,
  ScanImageError,
  type ImagePipeline,
} from "@/lib/scan/prepare-image";

const MB = 1024 * 1024;

/** Fichier du poids voulu, sans allouer son contenu. */
function photo(name: string, type: string, size: number): File {
  const file = new File(["x"], name, { type, lastModified: 1 });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

/** Navigateur simulé : décodage aux dimensions voulues, JPEG du poids voulu par qualité. */
function pipeline(dimensions: { width: number; height: number } | null, sizeAtQuality: (quality: number) => number) {
  const close = vi.fn();
  const encodeJpeg = vi.fn<ImagePipeline["encodeJpeg"]>(async (_image, _width, _height, quality) => {
    const blob = new Blob(["jpeg"], { type: "image/jpeg" });
    Object.defineProperty(blob, "size", { value: sizeAtQuality(quality) });
    return blob;
  });
  const decode = vi.fn<ImagePipeline["decode"]>(async () => (dimensions ? { ...dimensions, close } : null));
  return { pipeline: { decode, encodeJpeg }, encodeJpeg, decode, close };
}

describe("préparation de la photo avant le scan (#255)", () => {
  it("garde la photo d'origine si elle est déjà légère", async () => {
    const original = photo("etiquette.jpg", "image/jpeg", 800 * 1024);
    const { pipeline: browser, encodeJpeg, close } = pipeline({ width: 1600, height: 1200 }, () => 0);
    expect(await prepareScanImage(original, browser)).toBe(original);
    expect(encodeJpeg).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it("réduit une photo de 11 Mo à 2 000 px et ≈ 1,5 Mo, en JPEG", async () => {
    const original = photo("IMG_0001.png", "image/png", 11 * MB);
    const { pipeline: browser, encodeJpeg } = pipeline({ width: 4032, height: 3024 }, (q) => (q >= 0.8 ? 2 * MB : 1.2 * MB));
    const prepared = await prepareScanImage(original, browser);
    expect(prepared).toMatchObject({ name: "IMG_0001.jpg", type: "image/jpeg" });
    expect(prepared.size).toBeLessThanOrEqual(SCAN_TARGET_BYTES);
    expect(encodeJpeg.mock.calls.map((call) => [call[1], call[2], call[3]])).toEqual([
      [2000, 1500, 0.85],
      [2000, 1500, 0.75],
    ]);
  });

  it("garde l'orientation portrait et ne grossit jamais une petite photo", () => {
    expect(fitWithin(3024, 4032)).toEqual({ width: 1500, height: SCAN_MAX_DIMENSION });
    expect(fitWithin(640, 480)).toEqual({ width: 640, height: 480 });
  });

  it("convertit en JPEG un HEIC que le navigateur sait lire (Safari)", async () => {
    const original = photo("IMG_0002.HEIC", "image/heic", 1.8 * MB);
    const { pipeline: browser } = pipeline({ width: 1512, height: 2016 }, () => 900 * 1024);
    expect(await prepareScanImage(original, browser)).toMatchObject({ name: "IMG_0002.jpg", type: "image/jpeg" });
  });

  it("envoie tel quel, avec son type, un HEIC illisible par le navigateur : le serveur le convertit", async () => {
    // Chrome sous Windows ou Linux ne donne aucun type aux fichiers .heic.
    const original = photo("IMG_0003.heic", "", 2.5 * MB);
    const { pipeline: browser } = pipeline(null, () => 0);
    expect(await prepareScanImage(original, browser)).toMatchObject({ name: "IMG_0003.heic", type: "image/heic" });
  });

  it("refuse en français un HEIC trop lourd et illisible, avec le réglage iPhone à changer", async () => {
    const { pipeline: browser } = pipeline(null, () => 0);
    const error = await prepareScanImage(photo("IMG_0004.heic", "image/heic", 6 * MB), browser).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ScanImageError);
    expect((error as Error).message).toContain("«\u00a0Le plus compatible\u00a0»");
    expect((error as Error).message).toContain("6 Mo");
  });

  it("refuse en français une photo qui reste trop lourde après réduction", async () => {
    const { pipeline: browser } = pipeline({ width: 2000, height: 2000 }, () => SCAN_UPLOAD_MAX_BYTES + 1);
    await expect(prepareScanImage(photo("bruit.jpg", "image/jpeg", 9 * MB), browser)).rejects.toThrow(/Photo trop lourde .*4 Mo au maximum/);
  });

  it("refuse un fichier qui n'est pas une photo acceptée", async () => {
    const { pipeline: browser, decode } = pipeline({ width: 10, height: 10 }, () => 0);
    await expect(prepareScanImage(photo("etiquette.pdf", "application/pdf", 1000), browser)).rejects.toThrow(/JPG, PNG, WebP ou HEIC/);
    expect(decode).not.toHaveBeenCalled();
  });

  it("reconnaît le HEIC à son type ou à son extension", () => {
    expect(isHeicFile({ name: "a.jpg", type: "image/heif" })).toBe(true);
    expect(isHeicFile({ name: "IMG.HEIC", type: "" })).toBe(true);
    expect(isHeicFile({ name: "a.jpg", type: "image/jpeg" })).toBe(false);
    expect(isAcceptedScanImage({ name: "a.gif", type: "image/gif" })).toBe(false);
    expect(isAcceptedScanImage({ name: "a.webp", type: "image/webp" })).toBe(true);
  });
});
