"use strict";

// Yopiq kanalning ID'sini topadi (yopiq kanalda username bo'lmaydi).
//
//   1) Botni kanalga admin qiling
//   2) Kanalga istalgan post yozing (keyin o'chirib yuborsangiz ham bo'ladi)
//   3) npm run find-channel
//
// Chiqqan ID'ni functions/.env ga yozing: TELEGRAM_CHANNEL=-100...

const { loadEnv, requireEnv } = require("./_env");
const { createTelegramClient } = require("../src/telegram");

async function main() {
  loadEnv();
  const telegram = createTelegramClient(requireEnv("TELEGRAM_BOT_TOKEN", "Uni functions/.bot.env fayliga yozing."));

  const hook = await telegram.call("getWebhookInfo");
  if (hook.url) {
    console.error(
      "\n✗ Bot webhook rejimida, yangi postlar Cloud Function'ga ketyapti.\n" +
        "  Kanal ID'sini Firebase konsol → Functions → Logs dagi\n" +
        "  \"Ruxsat etilmagan kanal\" yozuvidan (chat_id) oling.\n",
    );
    process.exit(1);
  }

  // offset bermaymiz: update'lar o'chmaydi, keyin bot ularni baribir qayta ishlaydi
  const updates = await telegram.call("getUpdates", {
    timeout: 0,
    allowed_updates: ["channel_post", "edited_channel_post", "message", "edited_message", "my_chat_member"],
  });

  const channels = new Map();
  for (const u of updates) {
    const chat = (u.channel_post || u.edited_channel_post || u.message || u.edited_message || u.my_chat_member || {}).chat;
    if (chat && ["channel", "supergroup", "group"].includes(chat.type)) channels.set(chat.id, chat);
  }

  if (!channels.size) {
    console.log(
      "\nHali birorta kanal ko'rinmadi.\n" +
        "  • Bot kanalga ADMIN qilinganini tekshiring\n" +
        "  • Kanalga yangi post yozing, so'ng skriptni qayta ishga tushiring\n",
    );
    return;
  }

  console.log("\nBot ko'rgan kanal va guruhlar:\n");
  for (const chat of channels.values()) {
    console.log(`  ${chat.title}  (${chat.type === "channel" ? "kanal" : "guruh"})`);
    console.log(`  TELEGRAM_CHANNEL=${chat.id}\n`);
  }
  console.log("Kerakli qatorni functions/.env fayliga nusxalang.");
}

main().catch((err) => {
  console.error("✗", err.message);
  process.exit(1);
});
