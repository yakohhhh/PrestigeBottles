import sharp from 'sharp';

/**
 * Image d'un code-barres EAN-13 dessinée à partir de la table d'encodage GS1
 * (tests uniquement) : déterministe, sans photo tierce versionnée.
 */

const L_CODES = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G_CODES = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R_CODES = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
/** Parité des six premiers chiffres codés, selon le chiffre implicite de tête. */
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

/** Modules (1 = barre noire) d'un EAN-13, gardes comprises. */
export function ean13Modules(code: string): string {
  if (!/^\d{13}$/.test(code)) throw new Error(`EAN-13 attendu : ${code}`);
  const digits = code.split('').map(Number);
  const parity = PARITY[digits[0]];
  let modules = '101';
  for (let i = 1; i <= 6; i += 1) modules += (parity[i - 1] === 'L' ? L_CODES : G_CODES)[digits[i]];
  modules += '01010';
  for (let i = 7; i <= 12; i += 1) modules += R_CODES[digits[i]];
  return `${modules}101`;
}

/** PNG en niveaux de gris : barres de `moduleWidth` pixels, zone de silence de 11 modules. */
export async function renderEan13(code: string, options: { moduleWidth?: number; height?: number } = {}): Promise<Buffer> {
  const moduleWidth = options.moduleWidth ?? 4;
  const height = options.height ?? 160;
  const quiet = 11;
  const modules = `${'0'.repeat(quiet)}${ean13Modules(code)}${'0'.repeat(quiet)}`;
  const width = modules.length * moduleWidth;
  const margin = 20;
  const fullHeight = height + 2 * margin;
  const pixels = Buffer.alloc(width * fullHeight, 255);
  for (let y = margin; y < margin + height; y += 1) {
    for (let m = 0; m < modules.length; m += 1) {
      if (modules[m] !== '1') continue;
      pixels.fill(0, y * width + m * moduleWidth, y * width + (m + 1) * moduleWidth);
    }
  }
  return sharp(pixels, { raw: { width, height: fullHeight, channels: 1 } }).png().toBuffer();
}
