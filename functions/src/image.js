"use strict";

const sharp = require("sharp");

// Firestore hujjati 1 MB dan oshmasligi kerak, panel ham rasmni base64 qilib
// saqlaydi. Shuning uchun rasmni kichraytirib, JPEG qilib siqamiz.
const MAX_BASE64_LENGTH = 600 * 1024;
const ATTEMPTS = [
  { size: 1000, quality: 72 },
  { size: 800, quality: 65 },
  { size: 600, quality: 60 },
];

/** @param {Buffer} input  @returns {Promise<string>} base64 JPEG */
async function compressToBase64(input) {
  let last = "";
  for (const { size, quality } of ATTEMPTS) {
    const jpeg = await sharp(input)
      .rotate() // EXIF bo'yicha to'g'rilaydi
      .resize({ width: size, height: size, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();
    last = jpeg.toString("base64");
    if (last.length <= MAX_BASE64_LENGTH) return last;
  }
  return last;
}

module.exports = { compressToBase64 };
