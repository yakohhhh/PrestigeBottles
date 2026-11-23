import sharp from 'sharp';

/**
 * Étiquettes synthétiques rendues en image (SVG → PNG par sharp) pour comparer
 * les langues Tesseract sans photo tierce. Textes inventés pour le test ou
 * mentions légales génériques : aucune donnée de marché. Le corpus de photos
 * réelles reste à constituer (#86).
 */
export interface SyntheticLabel {
  id: string;
  lines: string[];
  expected: { producer?: string; appellation?: string; vintage?: number | null };
}

export const SYNTHETIC_LABELS: SyntheticLabel[] = [
  {
    id: 'es-ribera',
    lines: ['BODEGAS Y VIÑEDOS EJEMPLO', 'FUNDADA EN 1970', 'RIBERA DEL DUERO', 'Denominación de Origen', 'COSECHA 2015', 'Contiene sulfitos'],
    expected: { producer: 'Bodegas y Viñedos Ejemplo', appellation: 'Ribera del Duero', vintage: 2015 },
  },
  {
    id: 'es-rioja',
    lines: ['SEÑORÍO DE MUESTRA', 'RIOJA', 'Denominación de Origen Calificada', 'GRAN RESERVA', 'AÑADA 2012', 'Embotellado en la propiedad'],
    expected: { producer: 'Señorío de Muestra', appellation: 'Rioja', vintage: 2012 },
  },
  {
    id: 'es-priorat',
    lines: ['CELLER DE PROVA', 'PRIORAT', "Denominació d'Origen Qualificada", 'Collita 2017', 'Producto de España'],
    expected: { producer: 'Celler de Prova', appellation: 'Priorat', vintage: 2017 },
  },
  {
    id: 'es-cava',
    lines: ['FINCA LA PRUEBA', 'CAVA', 'Brut Nature', 'Reserva', 'Elaborado y embotellado por', 'Vendimia 2019'],
    expected: { producer: 'Finca la Prueba', appellation: 'Cava', vintage: 2019 },
  },
  {
    id: 'es-toro',
    lines: ['VIÑEDOS DEL ENSAYO', 'TORO', 'Crianza', 'Cosecha 2018', 'Vino tinto · 75 cl · 14,5% vol'],
    expected: { producer: 'Viñedos del Ensayo', appellation: 'Toro', vintage: 2018 },
  },
  {
    id: 'fr-saint-joseph',
    lines: ['DOMAINE DE L’ESSAI', 'SAINT-JOSEPH', "Appellation Saint-Joseph Contrôlée", 'Millésime 2016', 'Mis en bouteille au domaine'],
    expected: { producer: "Domaine de l'Essai", appellation: 'Saint-Joseph', vintage: 2016 },
  },
];

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&apos;');
}

/** Étiquette crème, texte sombre centré, une ligne par mention. */
export async function renderLabel(lines: string[], width = 1200): Promise<Buffer> {
  const lineHeight = 90;
  const height = lineHeight * (lines.length + 1);
  const text = lines
    .map((line, index) => {
      const size = index === 0 ? 58 : 44;
      return `<text x="50%" y="${(index + 1) * lineHeight}" font-family="Georgia, 'Times New Roman', serif" font-size="${size}" text-anchor="middle" fill="#2b1d16">${escapeXml(line)}</text>`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#f4ecd8"/>${text}</svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toBuffer();
}
