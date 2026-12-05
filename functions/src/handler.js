"use strict";

const { parseCaption, looksLikeProduct, hasOrderLine } = require("./parser");

// Kanal postlari `pending_products` kolleksiyasiga qoralama bo'lib tushadi.
// Admin panelda kategoriya va sonini tanlab tasdiqlagandan keyingina
// `products` ga qo'shiladi.
//
// status:
//   incomplete — albomning matnsiz rasmi keldi, matn hali kelmagan
//   pending    — panelda ko'rib chiqishni kutyapti
//   approved   — mahsulot qo'shildi (product_id bor)
//   rejected   — admin rad etdi
//   ignored    — post mahsulot emas (narx yo'q)
const COLLECTION = "pending_products";

const IMAGE_RANK = { photo: 2, document: 2, video_thumbnail: 1 };

function pickMedia(msg) {
  if (Array.isArray(msg.photo) && msg.photo.length) {
    const fit = msg.photo.filter((p) => !p.file_size || p.file_size < 20 * 1024 * 1024);
    const best = (fit.length ? fit : msg.photo)[(fit.length ? fit : msg.photo).length - 1];
    return { fileId: best.file_id, fileUniqueId: best.file_unique_id, kind: "photo" };
  }
  if (msg.document && /^image\//.test(msg.document.mime_type || "")) {
    return { fileId: msg.document.file_id, fileUniqueId: msg.document.file_unique_id, kind: "document" };
  }
  const video = msg.video || msg.animation || msg.video_note;
  const thumb = video && (video.thumbnail || video.thumb);
  if (thumb) {
    return { fileId: thumb.file_id, fileUniqueId: thumb.file_unique_id, kind: "video_thumbnail" };
  }
  return null;
}

/** Shu xabardagi rasm hujjatdagi rasmdan yaxshiroqmi (yoki rasm umuman yo'qmi) */
function shouldReplaceImage(existing, media, messageId) {
  if (!media) return false;
  if (!existing || !existing.image) return true;
  const oldRank = IMAGE_RANK[existing.image_source] || 0;
  const newRank = IMAGE_RANK[media.kind] || 0;
  if (newRank !== oldRank) return newRank > oldRank;
  if (messageId === existing.image_message_id) {
    return media.fileUniqueId !== existing.image_file_unique_id; // post tahririda rasm almashtirilgan
  }
  return messageId < (existing.image_message_id || Infinity); // albomning birinchi rasmi asosiy
}

function postLink(chat, messageId) {
  if (chat.username) return `https://t.me/${chat.username}/${messageId}`;
  return `https://t.me/c/${String(chat.id).replace(/^-100/, "")}/${messageId}`;
}

function docIdFor(msg) {
  const chat = String(Math.abs(Number(msg.chat.id)));
  return msg.media_group_id ? `tg_${chat}_g${msg.media_group_id}` : `tg_${chat}_m${msg.message_id}`;
}

function imageWarnings(doc) {
  const w = [];
  if (!doc.image) w.push("Rasm yo'q — panelda qo'shing");
  else if (doc.image_source === "video_thumbnail") w.push("Rasm videodan olingan kadr, sifati past bo'lishi mumkin");
  if (doc.image_error) w.push("Rasmni yuklab bo'lmadi");
  return w;
}

/**
 * @param {object} deps
 * @param {FirebaseFirestore.Firestore} deps.db
 * @param {{downloadFile: (id: string) => Promise<Buffer>}} deps.telegram
 * @param {(buf: Buffer) => Promise<string>} deps.compress
 * @param {() => any} deps.serverTimestamp
 * @param {string} deps.allowedChannel  "@username" yoki "-100123..." (vergul bilan bir nechta)
 * @param {{info: Function, warn: Function, error: Function}} [deps.logger]
 */
function createUpdateHandler(deps) {
  const { db, telegram, compress, serverTimestamp } = deps;
  const logger = deps.logger || console;
  const allowed = String(deps.allowedChannel || "")
    .split(",")
    .map((s) => s.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);

  function isAllowed(chat) {
    if (!chat || !["channel", "supergroup", "group"].includes(chat.type)) return false;
    return allowed.includes(String(chat.id)) || (chat.username && allowed.includes(chat.username.toLowerCase()));
  }

  // Guruhda mijozlar ham yozadi ("Narxi qancha?"), shuning uchun faqat
  // adminlar postini olamiz. Adminlar ro'yxati 5 daqiqa keshlanadi.
  const adminCache = new Map();
  async function isFromAdmin(msg) {
    if (msg.chat.type === "channel") return true; // kanalga faqat adminlar yozadi
    if (msg.sender_chat) {
      if (msg.sender_chat.id === msg.chat.id) return true; // anonim admin (guruh nomidan)
      if (msg.is_automatic_forward && msg.sender_chat.type === "channel") return true; // bog'langan kanal posti
      return false;
    }
    if (!msg.from) return false;
    const cached = adminCache.get(msg.chat.id);
    let ids = cached && Date.now() - cached.at < 5 * 60 * 1000 ? cached.ids : null;
    if (!ids) {
      const admins = await telegram.call("getChatAdministrators", { chat_id: msg.chat.id });
      ids = new Set(admins.map((a) => a.user.id));
      adminCache.set(msg.chat.id, { ids, at: Date.now() });
    }
    return ids.has(msg.from.id);
  }

  return async function handleUpdate(update) {
    const msg = update.channel_post || update.edited_channel_post || update.message || update.edited_message;
    if (!msg) return { skipped: "unsupported_update" };
    const isEdit = Boolean(update.edited_channel_post || update.edited_message);

    if (!isAllowed(msg.chat)) {
      logger.warn("Ruxsat etilmagan chat xabari o'tkazib yuborildi", {
        chat_id: msg.chat && msg.chat.id,
        type: msg.chat && msg.chat.type,
        username: msg.chat && msg.chat.username,
        title: msg.chat && msg.chat.title,
      });
      return { skipped: "channel_not_allowed" };
    }

    if (!(await isFromAdmin(msg))) return { skipped: "not_admin" };

    const caption = String(msg.caption ?? msg.text ?? "");
    const hasCaption = caption.trim().length > 0;
    const media = pickMedia(msg);
    // Narx yozilgan post — yoki narxsiz, lekin rasmi va "Zakaz: @..." qatori bor sotuv posti
    // (narxni admin panelda yozadi)
    const isProduct = hasCaption && (looksLikeProduct(caption) || (Boolean(media) && hasOrderLine(caption)));
    const ref = db.collection(COLLECTION).doc(docIdFor(msg));

    const before = await ref.get();
    const existing = before.exists ? before.data() : null;

    // Albomsiz, narxsiz post (e'lon, tabrik va h.k.) — mahsulot emas
    if (!msg.media_group_id && !isProduct && !existing) return { skipped: "not_product" };
    // Albomning matnsiz rasmi: faqat rasmni saqlaymiz
    if (!hasCaption && !media) return { skipped: "empty" };

    // Rasmni tranzaksiyadan oldin yuklab olamiz (tarmoq so'rovi uzoq davom etadi)
    let newImage = null;
    let imageError = false;
    if (shouldReplaceImage(existing, media, msg.message_id)) {
      try {
        const buf = await telegram.downloadFile(media.fileId);
        newImage = await compress(buf);
      } catch (err) {
        imageError = true;
        logger.error("Rasmni yuklab/siqib bo'lmadi", { message_id: msg.message_id, error: String(err.message || err) });
      }
    }

    const parsed = hasCaption ? parseCaption(caption) : null;

    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const cur = snap.exists ? snap.data() : null;

      let productRef = null;
      let productSnap = null;
      if (cur && cur.status === "approved" && cur.product_id && parsed && parsed.newPrice !== null) {
        productRef = db.collection("products").doc(cur.product_id);
        productSnap = await tx.get(productRef);
      }

      const next = cur ? { ...cur } : {
        name: "",
        desc: "",
        new_price: null,
        old_price: null,
        image: "",
        image_source: "",
        image_message_id: null,
        image_file_unique_id: "",
        status: "incomplete",
        product_id: "",
        raw_caption: "",
        parse_warnings: [],
        posted_at: new Date((msg.date || 0) * 1000),
        source: {
          chat_id: msg.chat.id,
          chat_title: msg.chat.title || "",
          chat_username: msg.chat.username || "",
          media_group_id: msg.media_group_id || "",
          message_id: msg.message_id,
          link: postLink(msg.chat, msg.message_id),
        },
      };

      if (parsed) {
        next.name = parsed.name;
        next.desc = parsed.desc;
        next.new_price = parsed.newPrice;
        next.old_price = parsed.oldPrice;
        next.raw_caption = caption;
        next.parse_warnings = parsed.warnings;
        next.source = { ...next.source, message_id: msg.message_id, link: postLink(msg.chat, msg.message_id) };
        if (next.status === "incomplete" || next.status === "ignored") {
          next.status = isProduct ? "pending" : "ignored";
        }
      }

      if (newImage && shouldReplaceImage(cur, media, msg.message_id)) {
        next.image = newImage;
        next.image_source = media.kind;
        next.image_message_id = msg.message_id;
        next.image_file_unique_id = media.fileUniqueId;
        next.image_error = false;
      } else if (imageError && !next.image) {
        next.image_error = true;
      }

      next.warnings = [...(next.parse_warnings || []), ...imageWarnings(next)];
      next.updated_at = serverTimestamp();
      if (!cur) next.created_at = serverTimestamp();
      if (isEdit) next.edited_at = serverTimestamp();

      tx.set(ref, next);

      // Kanalda narx o'zgartirilsa, allaqachon qo'shilgan mahsulot narxini ham yangilaymiz
      let priceSynced = false;
      if (productRef && productSnap && productSnap.exists) {
        const product = productSnap.data();
        const newPrice = parsed.newPrice;
        // Postda eski narx yozilmagan bo'lsa: avval chegirma bo'lmagan mahsulotga
        // o'zimizdan chegirma "yasab" qo'ymaymiz
        const hadDiscount = (product.old_price || 0) > (product.new_price || 0);
        const oldPrice = parsed.oldPrice !== null
          ? parsed.oldPrice
          : hadDiscount ? Math.max(product.old_price, newPrice) : newPrice;
        if (product.new_price !== newPrice || product.old_price !== oldPrice) {
          tx.update(productRef, { new_price: newPrice, old_price: oldPrice });
          priceSynced = true;
        }
      }

      return { id: ref.id, status: next.status, imageUpdated: Boolean(newImage), priceSynced };
    });
  };
}

module.exports = { createUpdateHandler, pickMedia, shouldReplaceImage, docIdFor, COLLECTION };
