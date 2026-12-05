"use strict";

// Lokal skriptlar uchun umumiy sozlash:
//   functions/.env      — TELEGRAM_CHANNEL (Cloud Function ham shuni o'qiydi)
//   functions/.bot.env  — TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET (gitga tushmaydi)
//   GOOGLE_APPLICATION_CREDENTIALS — Firebase service account JSON fayli yo'li

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const PROJECT_ID = "mumtozashop-98fe7";

function loadEnv() {
  for (const name of [".env", ".bot.env"]) {
    const file = path.join(ROOT, name);
    if (fs.existsSync(file)) process.loadEnvFile(file);
  }
}

function requireEnv(name, hint) {
  const value = process.env[name];
  if (!value) {
    console.error(`\n✗ ${name} topilmadi. ${hint}\n`);
    process.exit(1);
  }
  return value;
}

function initFirestore() {
  const { initializeApp, applicationDefault } = require("firebase-admin/app");
  const { getFirestore, FieldValue } = require("firebase-admin/firestore");

  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!credPath || !fs.existsSync(credPath)) {
    console.error(
      "\n✗ Firebase service account kaliti topilmadi.\n" +
        "  Firebase konsol → Project settings → Service accounts → Generate new private key.\n" +
        "  Faylni functions/service-account.json qilib saqlang va .bot.env ga yozing:\n" +
        "  GOOGLE_APPLICATION_CREDENTIALS=./service-account.json\n",
    );
    process.exit(1);
  }
  process.env.GOOGLE_APPLICATION_CREDENTIALS = path.resolve(ROOT, credPath);
  initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
  return { db: getFirestore(), FieldValue };
}

module.exports = { loadEnv, requireEnv, initFirestore, PROJECT_ID, ROOT };
