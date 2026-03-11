const { createWorker } = require('tesseract.js');
const path = require('path');
const sharpLib = require('sharp');
const sharp = sharpLib.default ?? sharpLib;
const fs = require('fs');

(async () => {
  const svgImg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200">
      <rect width="600" height="200" fill="white"/>
      <text x="20" y="80" font-size="48" font-family="serif" fill="black">CHATEAU MARGAUX</text>
      <text x="20" y="140" font-size="36" font-family="serif" fill="black">Grand Cru 2015</text>
    </svg>`
  );

  const processed = await sharp(svgImg)
    .resize({ width: 2400, withoutEnlargement: false })
    .grayscale().normalise().sharpen().png()
    .toBuffer();

  console.log('Image size:', processed.length);
  
  // Test 1: no langPath, just eng
  try {
    const w = await createWorker('eng', 1, { logger: () => {} });
    const { data } = await w.recognize(processed);
    console.log('TEST eng only:', data.text.trim().substring(0, 100));
    await w.terminate();
  } catch(e) {
    console.error('TEST eng only FAILED:', e.message);
  }
})().then(() => fs.unlinkSync(__filename)).catch(e => { console.error(e.message); try { fs.unlinkSync(__filename); } catch{} });
