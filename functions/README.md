# Telegram → Admin panel bot

Kanalga mahsulot posti (rasm + matn + `Narxi: ...`) joylansa, bot uni avtomatik
olib, admin paneldagi **Telegram** bo'limiga qoralama qilib qo'yadi. Siz u yerda
kategoriya va sonini tanlab **bir tugma** bilan do'konga qo'shasiz.

```
Kanal posti ──► bot ──► pending_products (qoralama) ──► panel: tekshirish ──► products
```

## Bot nimani qiladi

| Postda | Panelga tushadi |
|---|---|
| 1-qator | Nom (oxiridagi emoji olib tashlanadi) |
| `Narxi: 95.000` | Narx: 95000 (`95 000 so'm`, `95 ming`, `Narxi: 120.000 ➜ 95.000` ham tushunadi) |
| Qolgan qatorlar | Tavsif (emoji belgilar `•` ga aylanadi) |
| `Zakaz: @...` | Tashlab yuboriladi |
| Rasm / albom | Birinchi rasm, siqilgan holda (~100–300 KB) |
| Video | Videoning kadri. Sifati past bo'ladi, panel ogohlantiradi |

- `Narxi` yozilmagan postlar (e'lon, tabrik) e'tiborga olinmaydi.
- Kanalda postni tahrirlasangiz, qoralama ham yangilanadi. Mahsulot allaqachon
  do'konga qo'shilgan bo'lsa, **narxi ham do'konda yangilanadi** (kategoriya, son, rasmga tegmaydi).
- Rad etilgan post qayta chiqmaydi.
- Kanal ham, guruh (supergroup) ham bo'ladi. Guruhda faqat **adminlar** posti olinadi,
  mijozlarning "Narxi qancha?" kabi xabarlari e'tiborsiz qoladi.
- Bot faqat `.env` dagi kanalni (ID bo'yicha) tinglaydi: boshqa kanalga qo'shib qo'yishsa ham ishlamaydi.

## 1. Bir martalik sozlash

1. **Bot yaratish:** Telegram'da @BotFather → `/newbot` → nom bering → token oling.
2. **Botni kanalga admin qilish:** Kanal → Administrators → Add admin → botni toping.
   Hech qanday ruxsat (post joylash va h.k.) berish shart emas, admin bo'lishining o'zi yetadi.
3. **Maxfiy sozlamalar:**
   ```bash
   cd functions
   cp .bot.env.example .bot.env
   ```
   `.bot.env` ni ochib, tokenni va `openssl rand -hex 24` chiqargan so'zni yozing.
   Bu fayl gitga tushmaydi. Tokenni hech kimga (chatga ham) yubormang.
4. **Service account kaliti** (lokal rejim va import uchun):
   Firebase konsol → ⚙️ Project settings → Service accounts → *Generate new private key*.
   Faylni `functions/service-account.json` nomi bilan saqlang (gitga tushmaydi).
5. **Kanal ID'sini topish.** Kanal yopiq bo'lgani uchun username yo'q, `t.me/+...`
   taklif havolasi ham bu yerda ishlamaydi. Bot kanalni raqamli ID orqali taniydi:
   ```bash
   npm run find-channel
   ```
   Bot admin qilingandan keyin kanalga bitta post yozing (keyin o'chirsangiz ham bo'ladi).
   Skript `TELEGRAM_CHANNEL=-100...` qatorini chiqaradi, uni `functions/.env` ga nusxalang.

   *Boshqa yo'l:* kanalni https://web.telegram.org/a/ da oching. Manzil satrida
   `#-1234567890` ko'rinadi, ID esa `-100` + shu raqam bo'ladi: `-1001234567890`.

## 2. Botni ishga tushirish: ikkita yo'l

### A) Doim ishlaydi: Firebase Cloud Functions (tavsiya)

Loyiha hozir bepul **Spark** tarifida. Cloud Functions uchun **Blaze** tarifi kerak:
https://console.firebase.google.com/project/mumtozashop-98fe7/usage/details
Karta ulanadi, lekin bu hajmda (kuniga o'nlab post) bepul limitdan chiqmaydi.
Kutilmagan to'lovdan saqlanish uchun Google Cloud'da byudjet ogohlantirishi qo'ying (masalan, $1).

```bash
cd functions
firebase functions:secrets:set TELEGRAM_BOT_TOKEN        # tokenni kiriting
firebase functions:secrets:set TELEGRAM_WEBHOOK_SECRET   # .bot.env dagi bilan bir xil
cd .. && firebase deploy --only functions,firestore:rules
cd functions && npm run set-webhook
```

Shu bilan tayyor: kompyuter o'chiq bo'lsa ham bot ishlaydi.
Holatini tekshirish: `npm run set-webhook -- --info`.

### B) Bepul: Mac'da ishga tushirish

```bash
cd /Users/.../mumtozashopadmin && firebase deploy --only firestore:rules
cd functions && npm run local
```

Terminal ochiq turgan paytda ishlaydi. Mac o'chiq paytdagi postlarni Telegram
24 soat saqlaydi, keyingi ishga tushirishda ular ham keladi. Avval shu yo'l bilan
sinab ko'rib, keyin A ga o'tsa ham bo'ladi (`npm run set-webhook` qilinsa, lokal rejim o'z-o'zidan to'xtaydi).

## 3. Eski postlarni import qilish

Bot faqat u admin bo'lgandan **keyingi** postlarni ko'radi. Oldingilarini:

1. **Telegram Desktop** (https://desktop.telegram.org) ni o'rnating. Mac'dagi oddiy "Telegram"
   ilovasida eksport yo'q. Kanal/guruh → ⋮ → *Export chat history* →
   ✔ Photos, ✔ Videos yo'q bo'lsa ham bo'ladi (kadri olinadi), Format: **Machine-readable JSON**.
2. Avval ko'rib chiqing (hech narsa yozilmaydi):
   ```bash
   npm run import-export -- "/Users/.../Downloads/Telegram Desktop/ChatExport_2026-12-05" --dry-run
   ```
3. Hammasi to'g'ri bo'lsa, `--dry-run` siz qayta ishga tushiring. Guruhda faqat adminlar
   posti olinadi. Qayta ishga tushirilsa,
   oldin import qilinganlarini o'tkazib yuboradi. Panelda allaqachon bor nomlar
   **"Bu nomli mahsulot panelda allaqachon bor"** belgisi bilan chiqadi, ularni rad eting.

## Testlar

```bash
cd functions && npm test
```
