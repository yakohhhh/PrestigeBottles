const { createWorker } = require('tesseract.js');
const path = require('path');
const sharpLib = require('sharp');
const sharp = sharpLib.default ?? sharpLib;
const fs = require('fs');

const langPath = path.join(__dirname, 'src', 'ocr', '..', '..');
console.log('langPath:', langPath);
console.log('fra exists:', fs.existsSync(path.join(langPath, 'fra.traineddata')));
console.log('eng exists:', fs.existsSync(path.join(langPath, 'eng.traineddata')));

(async () => {
  // Create a white image with wine label text via SVG
  const svgImg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200">
      <rect width="600" height="200" fill="white"/>
      <text x="20" y="80" font-size="48" font-family="serif" fill="black">CHATEAU MARGAUX</text>
      <text x="20" y="140" font-size="36" font-family="serif" fill="black">Grand Cru Classe 2015</text>
    </svg>`
  );

  const testImg = await sharp(svgImg).png().toBuffer();
  const processed = await sharp(testImg)
    .resize({ width: 2400, withoutEnlargement: false })
    .grayscale()
    .normalise()
    .sharpen()
    .png()
    .toBuffer();

  console.log('Test image size:', processed.length, 'bytes');

  const worker = await createWorker('eng+fra', 1, { langPath, logger: () => {} });
  const { data } = await worker.recognize(processed);
  console.log('OCR result:', data.text.trim());
  await worker.terminate();
  
  // Cleanup
  fs.unlinkSync(path.join(__dirname, 'test-ocr.js'));
})().catch(e => {
  console.error('Error:', e.message);
  fs.unlinkSync(path.join(__dirname, 'test-ocr.js'));
});
