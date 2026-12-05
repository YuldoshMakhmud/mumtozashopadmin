"use strict";

// Firebase Cloud Function: Telegram webhook.
// Telegram har bir yangi/tahrirlangan kanal postini shu manzilga POST qiladi.

const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret, defineString } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

const { createUpdateHandler } = require("./src/handler");
const { createTelegramClient } = require("./src/telegram");
const { compressToBase64 } = require("./src/image");

const BOT_TOKEN = defineSecret("TELEGRAM_BOT_TOKEN");
const WEBHOOK_SECRET = defineSecret("TELEGRAM_WEBHOOK_SECRET");
// functions/.env faylida: TELEGRAM_CHANNEL=@kanal_username
const CHANNEL = defineString("TELEGRAM_CHANNEL");

initializeApp();

let handler = null;
function getHandler() {
  if (!handler) {
    handler = createUpdateHandler({
      db: getFirestore(),
      telegram: createTelegramClient(BOT_TOKEN.value()),
      compress: compressToBase64,
      serverTimestamp: () => FieldValue.serverTimestamp(),
      allowedChannel: CHANNEL.value(),
      logger,
    });
  }
  return handler;
}

exports.telegramWebhook = onRequest(
  {
    region: "europe-west1",
    secrets: [BOT_TOKEN, WEBHOOK_SECRET],
    memory: "512MiB",
    timeoutSeconds: 60,
    maxInstances: 5,
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).send("Method Not Allowed");
      return;
    }
    // Faqat Telegram (setWebhook'da berilgan maxfiy so'z bilan) chaqira oladi
    if (req.get("X-Telegram-Bot-Api-Secret-Token") !== WEBHOOK_SECRET.value()) {
      res.status(401).send("Unauthorized");
      return;
    }

    try {
      const result = await getHandler()(req.body || {});
      logger.info("Telegram update", { update_id: req.body && req.body.update_id, ...result });
    } catch (err) {
      // Xatoda ham 200 qaytaramiz, aks holda Telegram bir xil postni qayta-qayta yuboradi
      logger.error("Update'ni qayta ishlashda xato", { update_id: req.body && req.body.update_id, error: String(err.stack || err) });
    }
    res.status(200).send("ok");
  },
);
