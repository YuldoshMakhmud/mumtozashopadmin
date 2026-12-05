"use strict";

// Botni kompyuterda ishga tushirish (sinash uchun yoki Cloud Functions o'rniga).
// Kompyuter yoniq va skript ishlab turgan paytdagi postlarni oladi;
// o'chiq paytdagi postlarni Telegram 24 soatgacha saqlab turadi.
//
//   npm run local

const { loadEnv, requireEnv, initFirestore } = require("./_env");
const { createUpdateHandler } = require("../src/handler");
const { createTelegramClient } = require("../src/telegram");
const { compressToBase64 } = require("../src/image");

async function main() {
  loadEnv();
  const token = requireEnv("TELEGRAM_BOT_TOKEN", "Uni functions/.bot.env fayliga yozing.");
  const channel = requireEnv("TELEGRAM_CHANNEL", "functions/.env fayliga TELEGRAM_CHANNEL=@kanal_username yozing.");
  const { db, FieldValue } = initFirestore();
  const telegram = createTelegramClient(token);

  const me = await telegram.call("getMe");
  const hook = await telegram.call("getWebhookInfo");
  if (hook.url) {
    console.error(
      `\n✗ Bot hozir webhook rejimida (${hook.url}).\n` +
        "  Ikkalasi bir vaqtda ishlamaydi. Lokal sinash uchun avval: npm run set-webhook -- --delete\n",
    );
    process.exit(1);
  }

  const handle = createUpdateHandler({
    db,
    telegram,
    compress: compressToBase64,
    serverTimestamp: () => FieldValue.serverTimestamp(),
    allowedChannel: channel,
  });

  console.log(`✓ @${me.username} ishga tushdi, ${channel} postlarini kutyapti. To'xtatish: Ctrl+C`);

  let offset = 0;
  for (;;) {
    let updates = [];
    try {
      updates = await telegram.call("getUpdates", {
        offset,
        timeout: 50,
        allowed_updates: ["channel_post", "edited_channel_post", "message", "edited_message"],
      });
    } catch (err) {
      console.error("getUpdates xatosi, 5 soniyadan keyin qayta urinaman:", err.message);
      await new Promise((r) => setTimeout(r, 5000));
      continue;
    }
    for (const update of updates) {
      offset = update.update_id + 1;
      try {
        const result = await handle(update);
        console.log(new Date().toLocaleTimeString(), JSON.stringify(result));
        if (result.skipped === "not_product" || result.skipped === "not_admin") {
          // Nega o'tkazib yuborilganini tushunish uchun postning qisqacha ko'rinishi
          const m = update.message || update.edited_message || update.channel_post || update.edited_channel_post || {};
          const text = String(m.caption ?? m.text ?? "");
          const media = m.photo ? "rasm" : m.video ? "video" : m.document ? "fayl" : "yo'q";
          console.log(
            `   ↳ media: ${media}, albom: ${m.media_group_id ? "ha" : "yo'q"}, forward: ${m.forward_origin ? "ha" : "yo'q"}, ` +
              `matn: ${text ? JSON.stringify(text) : "(bo'sh)"}`,
          );
        }
      } catch (err) {
        console.error("Postni qayta ishlashda xato:", err);
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
