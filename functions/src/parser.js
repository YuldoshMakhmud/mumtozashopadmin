"use strict";

// Kanal postining matnini (caption) mahsulot maydonlariga ajratadi.
//
// Kutilgan shablon:
//   Rom&nd Better Than Palette — 06 Peony Nude 🎨     <- 1-qator: nom
//
//   • Yumshoq pushti-nude ranglar                      <- tavsif
//   • Matte + shimmer kombinatsiyasi
//
//   Narxi: 220.000                                     <- narx
//   Zakaz: @Mumtoza_Kbeauty                            <- tashlab yuboriladi

// Emoji va bezak belgilari (premium emoji ham matnda oddiy emoji bo'lib keladi)
const EMOJI = "(?:\\p{Extended_Pictographic}|\\p{Emoji_Modifier}|\\uFE0F|\\u200D|\\u20E3|[\\u{1F1E6}-\\u{1F1FF}])";
const LEADING_DECOR = new RegExp(`^(?:${EMOJI}|[•·▪▫◦●○■□►▶✓✔︎*\\-–—]|\\s)+`, "u");
const TRAILING_DECOR = new RegExp(`(?:${EMOJI}|\\s)+$`, "u");
const ONLY_DECOR = new RegExp(`^(?:${EMOJI}|[•·▪▫◦●○■□►▶✓✔︎*\\-–—_.=~]|\\s)*$`, "u");

// "Narxi", "Narhi", "Narx", "Нархи", "Цена", "Price" — so'zdan keyin harf kelmasligi kerak
const PRICE_WORD = "(?:yangi\\s+)?(?:narx|narh|нарх)(?:i|lari|и|лари)?|цена|price";
const PRICE_LINE = new RegExp(`^\\s*(?:\\p{Extended_Pictographic}|\\uFE0F|\\s)*(?:${PRICE_WORD})(?!\\p{L})\\s*[:\\-–—=]?\\s*(.*)$`, "iu");
const OLD_PRICE_LINE = new RegExp(`^\\s*(?:\\p{Extended_Pictographic}|\\uFE0F|\\s)*(?:eski|avvalgi|oldingi|старая)\\s+(?:narx|narh|нарх|цена)(?:i|и)?(?!\\p{L})\\s*[:\\-–—=]?\\s*(.*)$`, "iu");
// Yorliqsiz narx: "💰 145 000 so'm", "145.000 sum", "145 000 сум"
const CURRENCY_AMOUNT = /(\d[\d\s.,'’]*\d)\s*(?:so['’ʻ‘`]?m|сўм|сум|sum|uzs)(?!\p{L})/iu;
const CONTACT_LINE = /^\s*(?:\p{Extended_Pictographic}|️|\s)*(?:zakaz|buyurtma|murojaat|aloqa|admin|tel(?:efon)?|manzil)\b/iu;
const LINK_ONLY = /^(?:\s|@[\w\d_]+|https?:\/\/\S+|t\.me\/\S+|#[\p{L}\d_]+)+$/iu;

/** "95.000", "95 000 so'm", "1,250,000", "95 ming" -> raqam */
function parseAmounts(text) {
  const out = [];
  const re = /(\d[\d\s.,'’]*\d|\d)\s*(ming|k\b|mln|million)?/giu;
  let m;
  while ((m = re.exec(text)) !== null) {
    let value = parseInt(m[1].replace(/[\s.,'’]/g, ""), 10);
    if (!Number.isFinite(value)) continue;
    const unit = (m[2] || "").toLowerCase();
    if (unit === "ming" || unit === "k") value *= 1000;
    if (unit === "mln" || unit === "million") value *= 1000000;
    out.push(value);
  }
  return out;
}

function cleanName(line) {
  return line
    .replace(LEADING_DECOR, "")
    .replace(TRAILING_DECOR, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanDescLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return "";
  const hadBullet = LEADING_DECOR.test(trimmed) && trimmed.replace(LEADING_DECOR, "") !== trimmed;
  const body = trimmed.replace(LEADING_DECOR, "").replace(TRAILING_DECOR, "").trim();
  if (!body) return "";
  return hadBullet ? `• ${body}` : body;
}

/**
 * @param {string} caption
 * @returns {{name: string, desc: string, newPrice: number|null, oldPrice: number|null, warnings: string[]}}
 */
function parseCaption(caption) {
  const text = String(caption || "").replace(/\r\n?/g, "\n");
  const lines = text.split("\n");

  let name = "";
  let nameIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (ONLY_DECOR.test(line)) continue;
    if (PRICE_LINE.test(line) || CONTACT_LINE.test(line) || LINK_ONLY.test(line.trim())) continue;
    name = cleanName(line);
    nameIndex = i;
    break;
  }

  let newPrice = null;
  let oldPrice = null;
  const descLines = [];

  for (let i = 0; i < lines.length; i++) {
    if (i === nameIndex) continue;
    const line = lines[i];

    const oldMatch = line.match(OLD_PRICE_LINE);
    if (oldMatch) {
      const amounts = parseAmounts(oldMatch[1]);
      if (amounts.length) oldPrice = amounts[amounts.length - 1];
      continue;
    }

    const priceMatch = line.match(PRICE_LINE);
    if (priceMatch) {
      const amounts = parseAmounts(priceMatch[1]);
      if (amounts.length >= 2 && amounts[0] > amounts[amounts.length - 1]) {
        // "Narxi: 120.000 ➜ 95.000" — birinchisi eski, oxirgisi yangi narx
        oldPrice = amounts[0];
        newPrice = amounts[amounts.length - 1];
      } else if (amounts.length) {
        newPrice = amounts[0];
      }
      continue;
    }

    if (CONTACT_LINE.test(line) || LINK_ONLY.test(line.trim())) continue;

    const cleaned = cleanDescLine(line);
    if (cleaned) {
      descLines.push(cleaned);
    } else if (descLines.length && descLines[descLines.length - 1] !== "") {
      descLines.push(""); // paragraflar orasidagi bo'sh qatorni saqlaymiz
    }
  }

  while (descLines.length && descLines[descLines.length - 1] === "") descLines.pop();

  // "Narxi" yozilmagan, lekin "145 000 so'm" ko'rinishidagi summa bor
  if (newPrice === null) {
    for (const line of lines) {
      const m = line.match(CURRENCY_AMOUNT);
      if (!m) continue;
      const value = parseAmounts(m[1])[0];
      if (value >= 1000) {
        newPrice = value;
        const cleaned = cleanDescLine(line);
        const idx = descLines.indexOf(cleaned);
        if (idx !== -1 && cleaned.replace(CURRENCY_AMOUNT, "").replace(/[\s:—–\-•]/g, "").length < 3) descLines.splice(idx, 1);
        break;
      }
    }
    while (descLines.length && descLines[descLines.length - 1] === "") descLines.pop();
  }

  if (newPrice !== null && newPrice < 1000) newPrice = null; // "1 - 2 marta" kabi raqamlar narx emas
  if (oldPrice !== null && (oldPrice < 1000 || (newPrice !== null && oldPrice <= newPrice))) oldPrice = null;

  const warnings = [];
  if (!name) warnings.push("Nom topilmadi");
  if (newPrice === null) warnings.push("Narx topilmadi");
  if (name.length > 120) warnings.push("Nom juda uzun, tekshiring");

  return {
    name,
    desc: descLines.join("\n"),
    newPrice,
    oldPrice,
    warnings,
  };
}

/** Postni mahsulot deb hisoblash mumkinmi (oddiy e'lon/xabar emas) */
function looksLikeProduct(caption) {
  // "Narxi qancha?" kabi savollar emas — narx qatorida haqiqiy summa bo'lishi kerak
  return String(caption || "")
    .split(/\n/)
    .some((line) => {
      const m = line.match(PRICE_LINE);
      if (m && parseAmounts(m[1]).some((n) => n >= 1000)) return true;
      const c = line.match(CURRENCY_AMOUNT);
      return Boolean(c) && parseAmounts(c[1]).some((n) => n >= 1000);
    });
}

/** Sotuv posti belgisi: "Zakaz: @..." / "Buyurtma: ..." qatori (narx yozilmagan bo'lsa ham) */
const ORDER_LINE = /^\s*(?:\p{Extended_Pictographic}|\uFE0F|\s)*(?:zakaz|buyurtma|заказ)(?!\p{L})\s*[:\-–—]/imu;
function hasOrderLine(caption) {
  return ORDER_LINE.test(String(caption || ""));
}

module.exports = { parseCaption, parseAmounts, looksLikeProduct, hasOrderLine };
