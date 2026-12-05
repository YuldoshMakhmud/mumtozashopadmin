"use strict";

// Telegram Bot API uchun kichik mijoz (Node 22 ichidagi fetch bilan)

function createTelegramClient(token) {
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN berilmagan");
  const base = `https://api.telegram.org/bot${token}`;

  async function call(method, params = {}) {
    const res = await fetch(`${base}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    const body = await res.json().catch(() => ({}));
    if (!body.ok) {
      // Tokenni logga chiqarmaslik uchun faqat metod nomi va tavsif
      throw new Error(`Telegram ${method} xatosi: ${body.description || res.status}`);
    }
    return body.result;
  }

  /** file_id bo'yicha faylni yuklab, Buffer qaytaradi (bot uchun limit 20 MB) */
  async function downloadFile(fileId) {
    const file = await call("getFile", { file_id: fileId });
    const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
    if (!res.ok) throw new Error(`Faylni yuklab bo'lmadi: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }

  return { call, downloadFile };
}

module.exports = { createTelegramClient };
