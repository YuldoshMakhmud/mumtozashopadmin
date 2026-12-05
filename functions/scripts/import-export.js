"use strict";

// Bot kanalga qo'shilishidan OLDINGI postlarni import qiladi.
// Bot Telegram'dan eski postlarni ololmaydi, shuning uchun:
//   1) Telegram Desktop → kanal → ⋮ → Export chat history
//      Photos ✔, Format: Machine-readable JSON
//   2) npm run import-export -- "/yo'l/ChatExport_2026-12-05" --dry-run   (avval ko'rib chiqing)
//      npm run import-export -- "/yo'l/ChatExport_2026-12-05"             (yozish)
//
// Hammasi `pending_products` ga qoralama bo'lib tushadi, panelda tasdiqlaysiz.
// Qayta ishga tushirilsa, oldin import qilinganlarini o'tkazib yuboradi.

const fs = require("node:fs");
const path = require("node:path");
const { loadEnv, initFirestore } = require("./_env");
const { parseCaption, looksLikeProduct, hasOrderLine } = require("../src/parser");
const { compressToBase64 } = require("../src/image");
const { COLLECTION } = require("../src/handler");
const { createTelegramClient } = require("../src/telegram");

function flattenText(text) {
  if (typeof text === "string") return text;
  if (Array.isArray(text)) return text.map((p) => (typeof p === "string" ? p : p.text || "")).join("");
  return "";
}

function mediaOf(dir, m) {
  const exists = (rel) => rel && !rel.startsWith("(") && fs.existsSync(path.join(dir, rel));
  if (exists(m.photo)) return { file: m.photo, kind: "photo" };
  if (m.mime_type && m.mime_type.startsWith("image/") && exists(m.file)) return { file: m.file, kind: "document" };
  if (exists(m.thumbnail)) return { file: m.thumbnail, kind: "video_thumbnail" };
  return null;
}

/** Albomda matn bitta xabarda, rasmlar qo'shni xabarlarda bo'ladi — shularni topamiz */
function findImage(dir, messages, index) {
  const own = mediaOf(dir, messages[index]);
  if (own && own.kind !== "video_thumbnail") return own;
  const t0 = Number(messages[index].date_unixtime);
  let best = own;
  for (let d = 1; d <= 10; d++) {
    for (const j of [index - d, index + d]) {
      const m = messages[j];
      if (!m || m.type !== "message") continue;
      if (Math.abs(Number(m.date_unixtime) - t0) > 2) continue; // albom bir vaqtda yuboriladi
      if (flattenText(m.text).trim()) continue; // boshqa post
      if (m.from_id !== messages[index].from_id) continue; // boshqa odamning rasmi
      const media = mediaOf(dir, m);
      if (media && (!best || (best.kind === "video_thumbnail" && media.kind !== "video_thumbnail"))) best = media;
    }
    if (best && best.kind !== "video_thumbnail") break;
  }
  return best;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const dir = args.find((a) => !a.startsWith("--"));
  if (!dir || !fs.existsSync(path.join(dir, "result.json"))) {
    console.error('Ishlatish: npm run import-export -- "/eksport/papka" [--dry-run]\n(papka ichida result.json bo\'lishi kerak)');
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(path.join(dir, "result.json"), "utf8"));
  const messages = data.messages || [];
  const chatId = Number(`-100${data.id}`);
  const chatKey = String(Math.abs(chatId));
  console.log(`Kanal: ${data.name} (${messages.length} ta xabar)`);

  loadEnv();
  // Raqamli ID (yopiq kanal/guruh) username emas
  const configured = String(process.env.TELEGRAM_CHANNEL || "").split(",")[0].trim();
  const username = configured.startsWith("@") ? configured.slice(1) : "";

  // Guruhda mijozlar ham yozadi: faqat adminlar (va guruh nomidan anonim) postlarini olamiz
  let adminFromIds = null;
  if (!String(data.type || "").includes("channel")) {
    try {
      const telegram = createTelegramClient(process.env.TELEGRAM_BOT_TOKEN);
      const admins = await telegram.call("getChatAdministrators", { chat_id: chatId });
      adminFromIds = new Set([`channel${data.id}`, ...admins.map((a) => `user${a.user.id}`)]);
      console.log(`Guruh: faqat ${admins.filter((a) => !a.user.is_bot).length} ta admin postlari olinadi`);
    } catch (err) {
      console.warn(`⚠ Adminlar ro'yxatini olib bo'lmadi (${err.message}) — barcha a'zolar postlari ko'rib chiqiladi`);
    }
  }
  const { db, FieldValue } = dryRun ? { db: null, FieldValue: null } : initFirestore();

  const counts = { product: 0, written: 0, existed: 0, noImage: 0, noPrice: 0, notAdmin: 0 };

  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.type !== "message") continue;
    const caption = flattenText(m.text);
    if (!caption.trim()) continue;
    if (!looksLikeProduct(caption) && !(hasOrderLine(caption) && findImage(dir, messages, i))) continue;
    if (adminFromIds && !adminFromIds.has(m.from_id)) {
      counts.notAdmin++;
      continue;
    }
    counts.product++;

    const parsed = parseCaption(caption);
    const media = findImage(dir, messages, i);
    if (!media) counts.noImage++;
    if (parsed.newPrice === null) counts.noPrice++;

    if (dryRun) {
      const price = parsed.newPrice === null ? "NARX YO'Q" : parsed.newPrice.toLocaleString("ru-RU");
      console.log(`#${m.id}  ${parsed.name}  —  ${price}  ${media ? `[${media.kind}]` : "[RASM YO'Q]"}`);
      continue;
    }

    const ref = db.collection(COLLECTION).doc(`tg_${chatKey}_m${m.id}`);
    if ((await ref.get()).exists) {
      counts.existed++;
      continue;
    }

    let image = "";
    let imageError = false;
    if (media) {
      try {
        image = await compressToBase64(fs.readFileSync(path.join(dir, media.file)));
      } catch (err) {
        imageError = true;
        console.warn(`  #${m.id}: rasmni siqib bo'lmadi (${err.message})`);
      }
    }

    const warnings = [...parsed.warnings];
    if (!image) warnings.push(imageError ? "Rasmni yuklab bo'lmadi" : "Rasm yo'q — panelda qo'shing");
    else if (media.kind === "video_thumbnail") warnings.push("Rasm videodan olingan kadr, sifati past bo'lishi mumkin");

    await ref.set({
      name: parsed.name,
      desc: parsed.desc,
      new_price: parsed.newPrice,
      old_price: parsed.oldPrice,
      image,
      image_source: image ? media.kind : "",
      image_message_id: null,
      image_file_unique_id: "",
      status: "pending",
      product_id: "",
      raw_caption: caption,
      parse_warnings: parsed.warnings,
      warnings,
      posted_at: new Date(Number(m.date_unixtime) * 1000),
      created_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
      imported: true,
      source: {
        chat_id: chatId,
        chat_title: data.name || "",
        chat_username: username,
        media_group_id: "",
        message_id: m.id,
        link: username ? `https://t.me/${username}/${m.id}` : `https://t.me/c/${data.id}/${m.id}`,
      },
    });
    counts.written++;
    process.stdout.write(`\r  yozildi: ${counts.written}`);
  }

  console.log(
    `\n\nMahsulot postlari: ${counts.product}` +
      (dryRun ? "  (--dry-run: hech narsa yozilmadi)" : `\nYozildi: ${counts.written}, oldin bor edi: ${counts.existed}`) +
      `\nRasmsiz: ${counts.noImage}, narxsiz: ${counts.noPrice}` +
      (counts.notAdmin ? `\nAdmin bo'lmaganlar yozgani (o'tkazib yuborildi): ${counts.notAdmin}` : ""),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
