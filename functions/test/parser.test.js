"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parseCaption, parseAmounts, looksLikeProduct } = require("../src/parser");

// Kanaldagi haqiqiy postlar (premium emoji o'rniga oddiy emoji keladi)
const REXSONA = `Rexsona

🌸Hidlanishni oladi
🌸Terlashni oladi
🌸 Davolovchi
🌸Effekti aniq
🌸  Bir haftada 1 - 2 martani o'zi yetadi.

Lichebni terini davolovchi

Narxi: 95.000
Zakaz: @Mumtoza_Kbeauty`;

const ROMAND = `Rom&nd Better Than Palette — 06 Peony Nude 🎨

Kundalik make-up uchun eng nozik, eng nafis palet! 🌸

• Yumshoq pushti-nude ranglar
• Matte + shimmer kombinatsiyasi
• Oson aralashadi, tabiiy natija
• Kundalik va romantik koʻrinish

Narxi: 220.000
Zakaz: @Mumtoza_Kbeauty`;

const ATOPALM = `Atopalm — Yumshoq Tozalovchi Penka

🫧Yumshoq PAVlar bilan terini muloyim tozalaydi
🫧Teri barerini zaiflashtirmaydi, yuzni quritib yubormaydi.
🫧Quruq, normal va kombinatsiyalangan teri uchun mos

Narxi: 185.000
Zakaz: @Mumtoza_Kbeauty`;

test("Rexsona posti", () => {
  const r = parseCaption(REXSONA);
  assert.equal(r.name, "Rexsona");
  assert.equal(r.newPrice, 95000);
  assert.equal(r.oldPrice, null);
  assert.deepEqual(r.warnings, []);
  assert.equal(
    r.desc,
    [
      "• Hidlanishni oladi",
      "• Terlashni oladi",
      "• Davolovchi",
      "• Effekti aniq",
      "• Bir haftada 1 - 2 martani o'zi yetadi.",
      "",
      "Lichebni terini davolovchi",
    ].join("\n"),
  );
  assert.ok(!r.desc.includes("Zakaz"));
});

test("Rom&nd posti: nom oxiridagi emoji olib tashlanadi", () => {
  const r = parseCaption(ROMAND);
  assert.equal(r.name, "Rom&nd Better Than Palette — 06 Peony Nude");
  assert.equal(r.newPrice, 220000);
  assert.ok(r.desc.startsWith("Kundalik make-up uchun eng nozik, eng nafis palet!\n\n• Yumshoq"));
  assert.ok(r.desc.endsWith("• Kundalik va romantik koʻrinish"));
});

test("Atopalm posti", () => {
  const r = parseCaption(ATOPALM);
  assert.equal(r.name, "Atopalm — Yumshoq Tozalovchi Penka");
  assert.equal(r.newPrice, 185000);
  assert.equal(r.desc.split("\n").length, 3);
  assert.ok(r.desc.startsWith("• Yumshoq PAVlar"));
});

test("narx yozilishining turli shakllari", () => {
  assert.deepEqual(parseAmounts("95 000 so'm"), [95000]);
  assert.deepEqual(parseAmounts("1,250,000"), [1250000]);
  assert.deepEqual(parseAmounts("95 ming"), [95000]);
  assert.equal(parseCaption("X\nNarxi - 95 000 so'm").newPrice, 95000);
  assert.equal(parseCaption("X\nNARXI: 150.000 so'm").newPrice, 150000);
  assert.equal(parseCaption("X\n💰 Narxi: 150.000").newPrice, 150000);
});

test("chegirma: eski va yangi narx", () => {
  const a = parseCaption("Krem\nNarxi: 120.000 ➜ 95.000");
  assert.equal(a.oldPrice, 120000);
  assert.equal(a.newPrice, 95000);

  const b = parseCaption("Krem\nEski narxi: 150.000\nNarxi: 110.000");
  assert.equal(b.oldPrice, 150000);
  assert.equal(b.newPrice, 110000);
});

test("narxsiz post ogohlantirish beradi", () => {
  const r = parseCaption("Yangi mahsulotlar tez orada!");
  assert.equal(r.newPrice, null);
  assert.ok(r.warnings.includes("Narx topilmadi"));
  assert.equal(looksLikeProduct("Yangi mahsulotlar tez orada!"), false);
  assert.equal(looksLikeProduct(ROMAND), true);
  assert.equal(looksLikeProduct("Narxi qancha?"), false);
  assert.equal(looksLikeProduct("Narxi: kelishiladi"), false);
});

test("narxning boshqa yozilishlari", () => {
  assert.equal(parseCaption("Mist\nNarhi: 145.000").newPrice, 145000);
  assert.equal(parseCaption("Mist\nНархи: 145 000 сум").newPrice, 145000);
  assert.equal(parseCaption("Mist\nЦена: 145000").newPrice, 145000);
  assert.equal(parseCaption("Mist\nPrice - 145.000 so'm").newPrice, 145000);
  assert.equal(parseCaption("Mist\nNarxlari: 145.000").newPrice, 145000);
  assert.equal(parseCaption("Mist\nNarxsiz sovg'a 5000 dona").newPrice, null); // "Narxsiz" narx so'zi emas
});

test("yorliqsiz narx: 145 000 so'm", () => {
  const r = parseCaption("Centella mist\n\n🤍 Tinchlantiradi\n\n💰 145 000 so'm\nZakaz: @Mumtoza_Kbeauty");
  assert.equal(r.newPrice, 145000);
  assert.equal(r.desc, "• Tinchlantiradi");
  assert.equal(looksLikeProduct("Mist\n💰 145.000 sum"), true);
  assert.equal(looksLikeProduct("Bugun 3 ta buyurtma keldi"), false);
});
