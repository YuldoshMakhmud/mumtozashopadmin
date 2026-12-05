"use strict";

// Telegram'ga Cloud Function manzilini aytadi (deploy'dan keyin bir marta).
//
//   npm run set-webhook             — webhook'ni o'rnatadi
//   npm run set-webhook -- --delete — webhook'ni o'chiradi (lokal rejimga qaytish)
//   npm run set-webhook -- --info   — holatini ko'rsatadi

const { loadEnv, requireEnv, PROJECT_ID } = require("./_env");
const { createTelegramClient } = require("../src/telegram");

const DEFAULT_URL = `https://europe-west1-${PROJECT_ID}.cloudfunctions.net/telegramWebhook`;

async function main() {
  loadEnv();
  const telegram = createTelegramClient(requireEnv("TELEGRAM_BOT_TOKEN", "Uni functions/.bot.env fayliga yozing."));
  const args = process.argv.slice(2);

  if (args.includes("--delete")) {
    await telegram.call("deleteWebhook", { drop_pending_updates: false });
    console.log("✓ Webhook o'chirildi. Endi `npm run local` ishlatsa bo'ladi.");
    return;
  }

  if (!args.includes("--info")) {
    const secret = requireEnv(
      "TELEGRAM_WEBHOOK_SECRET",
      "functions/.bot.env ga yozing (firebase functions:secrets:set TELEGRAM_WEBHOOK_SECRET bilan bir xil bo'lsin).",
    );
    const url = args.find((a) => a.startsWith("https://")) || DEFAULT_URL;
    await telegram.call("setWebhook", {
      url,
      secret_token: secret,
      allowed_updates: ["channel_post", "edited_channel_post", "message", "edited_message"],
      max_connections: 5,
    });
    console.log(`✓ Webhook o'rnatildi: ${url}`);
  }

  const info = await telegram.call("getWebhookInfo");
  console.log({
    url: info.url || "(yo'q)",
    pending_update_count: info.pending_update_count,
    last_error: info.last_error_message || "(yo'q)",
  });
}

main().catch((err) => {
  console.error("✗", err.message);
  process.exit(1);
});
