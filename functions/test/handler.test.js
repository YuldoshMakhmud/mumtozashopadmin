"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createUpdateHandler } = require("../src/handler");

// Firestore'ning handler ishlatadigan qismi uchun xotiradagi soxta versiya
function fakeDb() {
  const store = new Map();
  const refFor = (col, id) => ({
    id,
    path: `${col}/${id}`,
    async get() {
      const data = store.get(`${col}/${id}`);
      return { exists: data !== undefined, data: () => structuredClone(data) };
    },
  });
  return {
    store,
    collection: (col) => ({ doc: (id) => refFor(col, id) }),
    async runTransaction(fn) {
      const writes = [];
      const tx = {
        get: (ref) => ref.get(),
        set: (ref, data) => writes.push(() => store.set(ref.path, structuredClone(data))),
        update: (ref, data) => writes.push(() => store.set(ref.path, { ...store.get(ref.path), ...data })),
      };
      const result = await fn(tx);
      writes.forEach((w) => w());
      return result;
    },
  };
}

function setup(overrides = {}) {
  const db = fakeDb();
  const downloads = [];
  const handle = createUpdateHandler({
    db,
    telegram: {
      async call(method) {
        if (method === "getChatAdministrators") return [{ user: { id: 111 } }];
        throw new Error(method);
      },
      async downloadFile(id) {
        downloads.push(id);
        if (id === "broken") throw new Error("404");
        return Buffer.from(id);
      },
    },
    compress: async (buf) => `b64:${buf.toString()}`,
    serverTimestamp: () => "TS",
    allowedChannel: "@Mumtoza_Shop",
    logger: { info() {}, warn() {}, error() {} },
    ...overrides,
  });
  return { db, handle, downloads };
}

const CHAT = { id: -1001234567890, type: "channel", title: "Mumtoza", username: "mumtoza_shop" };
const CAPTION = "Rexsona\n\n🌸Hidlanishni oladi\n\nNarxi: 95.000\nZakaz: @Mumtoza_Kbeauty";
const photo = (id) => [
  { file_id: `${id}_small`, file_unique_id: `${id}_s`, width: 90 },
  { file_id: id, file_unique_id: `${id}_u`, width: 1280 },
];
const post = (fields) => ({ update_id: 1, channel_post: { chat: CHAT, date: 1764900000, ...fields } });
const doc = (db, id) => db.store.get(`pending_products/${id}`);

test("bitta rasmli post qoralama bo'lib tushadi", async () => {
  const { db, handle, downloads } = setup();
  const r = await handle(post({ message_id: 10, photo: photo("p1"), caption: CAPTION }));
  assert.equal(r.status, "pending");
  const d = doc(db, "tg_1001234567890_m10");
  assert.equal(d.name, "Rexsona");
  assert.equal(d.new_price, 95000);
  assert.equal(d.image, "b64:p1"); // eng katta o'lcham olinadi
  assert.equal(d.image_source, "photo");
  assert.deepEqual(d.warnings, []);
  assert.equal(d.source.link, "https://t.me/mumtoza_shop/10");
  assert.deepEqual(downloads, ["p1"]);
});

test("albom: matn qaysi rasmda kelishidan qat'i nazar bitta mahsulot, birinchi rasm asosiy", async () => {
  const { db, handle } = setup();
  await handle(post({ message_id: 22, media_group_id: "777", photo: photo("third") }));
  let d = doc(db, "tg_1001234567890_g777");
  assert.equal(d.status, "incomplete");

  await handle(post({ message_id: 21, media_group_id: "777", photo: photo("second") }));
  await handle(post({ message_id: 20, media_group_id: "777", photo: photo("first"), caption: CAPTION }));
  d = doc(db, "tg_1001234567890_g777");
  assert.equal(d.status, "pending");
  assert.equal(d.image, "b64:first");
  assert.equal(d.source.message_id, 20);
  assert.equal(db.store.size, 1);
});

test("video post: kadr rasm sifatida olinadi va ogohlantirish chiqadi", async () => {
  const { db, handle } = setup();
  await handle(post({
    message_id: 30,
    video: { file_id: "vid", thumbnail: { file_id: "thumb", file_unique_id: "thumb_u" } },
    caption: CAPTION,
  }));
  const d = doc(db, "tg_1001234567890_m30");
  assert.equal(d.image, "b64:thumb");
  assert.equal(d.image_source, "video_thumbnail");
  assert.ok(d.warnings.some((w) => w.includes("videodan")));
});

test("albomda video va rasm bo'lsa, rasm ustun", async () => {
  const { db, handle } = setup();
  await handle(post({
    message_id: 40, media_group_id: "9",
    video: { thumbnail: { file_id: "thumb", file_unique_id: "t" } }, caption: CAPTION,
  }));
  await handle(post({ message_id: 41, media_group_id: "9", photo: photo("real") }));
  assert.equal(doc(db, "tg_1001234567890_g9").image, "b64:real");
});

test("narxsiz oddiy post e'tiborsiz qoldiriladi", async () => {
  const { db, handle } = setup();
  const r = await handle(post({ message_id: 50, photo: photo("x"), caption: "Yangi yil bilan! 🎄" }));
  assert.equal(r.skipped, "not_product");
  assert.equal(db.store.size, 0);
});

test("boshqa kanal posti qabul qilinmaydi", async () => {
  const { db, handle } = setup();
  const r = await handle({
    update_id: 2,
    channel_post: { chat: { id: -100999, type: "channel", username: "begona" }, message_id: 1, caption: CAPTION },
  });
  assert.equal(r.skipped, "channel_not_allowed");
  assert.equal(db.store.size, 0);
});

test("kanal ID bilan ham sozlasa bo'ladi", async () => {
  const { handle } = setup({ allowedChannel: "-1001234567890" });
  const r = await handle(post({ message_id: 60, photo: photo("a"), caption: CAPTION }));
  assert.equal(r.status, "pending");
});

test("rasm yuklanmasa ham qoralama yaratiladi", async () => {
  const { db, handle } = setup();
  await handle(post({ message_id: 70, photo: [{ file_id: "broken", file_unique_id: "b" }], caption: CAPTION }));
  const d = doc(db, "tg_1001234567890_m70");
  assert.equal(d.status, "pending");
  assert.equal(d.image, "");
  assert.ok(d.warnings.includes("Rasmni yuklab bo'lmadi"));
});

test("tahrir: rasm qayta yuklanmaydi, matn yangilanadi", async () => {
  const { db, handle, downloads } = setup();
  await handle(post({ message_id: 80, photo: photo("p"), caption: CAPTION }));
  await handle({
    update_id: 3,
    edited_channel_post: { chat: CHAT, message_id: 80, photo: photo("p"), caption: CAPTION.replace("95.000", "89.000") },
  });
  const d = doc(db, "tg_1001234567890_m80");
  assert.equal(d.new_price, 89000);
  assert.equal(d.edited_at, "TS");
  assert.deepEqual(downloads, ["p"]);
});

test("tasdiqlangan mahsulot narxi kanalda o'zgarsa, do'konda ham yangilanadi", async () => {
  const { db, handle } = setup();
  await handle(post({ message_id: 90, photo: photo("p"), caption: CAPTION }));
  const id = "tg_1001234567890_m90";
  // panel tasdiqlagandan keyingi holat
  db.store.set(`pending_products/${id}`, { ...doc(db, id), status: "approved", product_id: "prod1" });
  db.store.set("products/prod1", { name: "Rexsona", new_price: 95000, old_price: 95000, category: "Deo", quantity: 5 });

  const r = await handle({
    update_id: 4,
    edited_channel_post: { chat: CHAT, message_id: 90, photo: photo("p"), caption: CAPTION.replace("95.000", "85.000") },
  });
  assert.equal(r.priceSynced, true);
  const p = db.store.get("products/prod1");
  assert.equal(p.new_price, 85000);
  assert.equal(p.old_price, 85000); // o'zimizdan chegirma yasamaymiz
  assert.equal(p.category, "Deo"); // boshqa maydonlarga tegilmaydi
  assert.equal(doc(db, id).status, "approved");
});

test("rad etilgan qoralama tahrirdan keyin qayta paydo bo'lmaydi", async () => {
  const { db, handle } = setup();
  await handle(post({ message_id: 100, photo: photo("p"), caption: CAPTION }));
  const id = "tg_1001234567890_m100";
  db.store.set(`pending_products/${id}`, { ...doc(db, id), status: "rejected" });
  await handle({ update_id: 5, edited_channel_post: { chat: CHAT, message_id: 100, photo: photo("p"), caption: CAPTION } });
  assert.equal(doc(db, id).status, "rejected");
});

test("yopiq kanal (username yo'q): ID bo'yicha qabul qilinadi, havola t.me/c/ ko'rinishida", async () => {
  const { db, handle } = setup({ allowedChannel: "-1009876543210" });
  const privateChat = { id: -1009876543210, type: "channel", title: "Mumtoza yopiq" };
  const r = await handle({ update_id: 9, channel_post: { chat: privateChat, date: 1, message_id: 15, photo: photo("p"), caption: CAPTION } });
  assert.equal(r.status, "pending");
  assert.equal(doc(db, "tg_1009876543210_m15").source.link, "https://t.me/c/9876543210/15");

  const other = await handle({ update_id: 10, channel_post: { chat: { ...privateChat, id: -1001111 }, date: 1, message_id: 1, caption: CAPTION } });
  assert.equal(other.skipped, "channel_not_allowed");
});

const GROUP = { id: -1002444045235, type: "supergroup", title: "Korean Cosmetics Mumtoza" };
const groupMsg = (fields) => ({ update_id: 20, message: { chat: GROUP, date: 1, ...fields } });

test("guruh: admin posti qabul qilinadi", async () => {
  const { db, handle } = setup({ allowedChannel: "-1002444045235" });
  const r = await handle(groupMsg({ message_id: 7, from: { id: 111 }, photo: photo("p"), caption: CAPTION }));
  assert.equal(r.status, "pending");
  assert.equal(doc(db, "tg_1002444045235_m7").source.link, "https://t.me/c/2444045235/7");
});

test("guruh: anonim admin (guruh nomidan) posti qabul qilinadi", async () => {
  const { handle } = setup({ allowedChannel: "-1002444045235" });
  const r = await handle(groupMsg({ message_id: 8, sender_chat: GROUP, photo: photo("p"), caption: CAPTION }));
  assert.equal(r.status, "pending");
});

test("guruh: admin bo'lmagan odamning narxli xabari olinmaydi", async () => {
  const { db, handle } = setup({ allowedChannel: "-1002444045235" });
  const r = await handle(groupMsg({ message_id: 9, from: { id: 999 }, photo: photo("p"), caption: CAPTION }));
  assert.equal(r.skipped, "not_admin");
  assert.equal(db.store.size, 0);
});

test("guruh: mijozning 'Narxi qancha?' savoli mahsulot emas", async () => {
  const { db, handle } = setup({ allowedChannel: "-1002444045235" });
  const r = await handle(groupMsg({ message_id: 10, from: { id: 111 }, text: "Rexsona narxi qancha?" }));
  assert.equal(r.skipped, "not_product");
  assert.equal(db.store.size, 0);
});

test("guruh: tahrirlangan xabar (edited_message) ham ishlaydi", async () => {
  const { db, handle } = setup({ allowedChannel: "-1002444045235" });
  await handle(groupMsg({ message_id: 11, from: { id: 111 }, photo: photo("p"), caption: CAPTION }));
  await handle({ update_id: 21, edited_message: { chat: GROUP, date: 1, message_id: 11, from: { id: 111 }, photo: photo("p"), caption: CAPTION.replace("95.000", "99.000") } });
  assert.equal(doc(db, "tg_1002444045235_m11").new_price, 99000);
});

const MIST = "Terini tinchlantirish, namlantirish va yoshligini saqlash uchun mist!\n\n🤍10% Centella Asiatica — terini tinchlantirishga yordam beradi.\n\nZakaz: @Mumtoza_Kbeauty";

test("narxsiz, lekin rasm va Zakaz qatori bor post: narx ogohlantirishi bilan qabul qilinadi", async () => {
  const { db, handle } = setup({ allowedChannel: "-1002444045235" });
  const r = await handle(groupMsg({ message_id: 30, from: { id: 111 }, photo: photo("m"), caption: MIST }));
  assert.equal(r.status, "pending");
  const d = doc(db, "tg_1002444045235_m30");
  assert.equal(d.new_price, null);
  assert.equal(d.name, "Terini tinchlantirish, namlantirish va yoshligini saqlash uchun mist!");
  assert.ok(d.warnings.includes("Narx topilmadi"));
  assert.ok(!d.desc.includes("Zakaz"));
});

test("rasmsiz 'Zakaz:' matni mahsulot emas", async () => {
  const { db, handle } = setup({ allowedChannel: "-1002444045235" });
  const r = await handle(groupMsg({ message_id: 31, from: { id: 111 }, text: "Bugun yakshanba, dam olamiz\nZakaz: @Mumtoza_Kbeauty" }));
  assert.equal(r.skipped, "not_product");
  assert.equal(db.store.size, 0);
});
