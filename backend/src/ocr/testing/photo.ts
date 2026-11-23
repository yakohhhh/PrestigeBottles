import sharp from 'sharp';

/**
 * Photo de test portant des métadonnées sensibles : orientation EXIF 6
 * (appareil tenu à la verticale), marque d'appareil et position GPS. Les
 * pixels sont plus larges que hauts : l'orientation appliquée les inverse.
 */
export async function photoWithGps(width = 320, height = 200): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#d9c9a8' } })
    .jpeg({ quality: 90 })
    .withMetadata({ orientation: 6 })
    .withExif({
      IFD0: { Make: 'AppareilTest', Model: 'Modele-GPS', Software: 'test-exif' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '48/1 51/1 2400/100', GPSLongitudeRef: 'E', GPSLongitude: '2/1 21/1 300/100' },
    })
    .toBuffer();
}

/** Vrai si le JPEG contient encore un segment EXIF ou une trace des métadonnées de `photoWithGps`. */
export function containsExifTrace(buffer: Buffer): boolean {
  const text = buffer.toString('latin1');
  return text.includes('Exif\0\0') || text.includes('AppareilTest') || text.includes('Modele-GPS') || text.includes('GPS');
}
