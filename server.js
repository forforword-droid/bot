const express = require('express');
const path = require('path');

// =====================================
//  KONFIGURATSIYA
// =====================================
const BOT_TOKEN = "7923250275:AAGBsEJakPV0aq2dOIpzczf3-0YH1SsaZCs";
const ADMIN_ID  = "7957774091";
const WEB_APP_URL = process.env.WEB_APP_URL || "https://mini-app-production-34f6.up.railway.app";
const PORT = process.env.PORT || 3000;

// =====================================
//  EXPRESS — index.html ni serve qilish
// =====================================
const app = express();
app.use(express.json());

// index.html ni asosiy sahifa sifatida yuborish
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`✅ Web server ishga tushdi: http://localhost:${PORT}`);
});

// =====================================
//  TELEGRAM BOT (Long Polling)
// =====================================
let offset = 0;

async function sendMessage(chatId, text, parseMode = 'HTML') {
  const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: text,
      parse_mode: parseMode,
    }),
  });
  return res.json();
}

async function sendMessageWithButton(chatId, text, webAppUrl) {
  const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: text,
      reply_markup: {
        inline_keyboard: [[
          {
            text: "🛒 Buyurtma berish",
            web_app: { url: webAppUrl }
          }
        ]]
      }
    }),
  });
  return res.json();
}

// Supabase orqali sozlamalarni yangilash
async function updateSupabaseSettings(price, stock) {
  const SUPABASE_URL = "https://jhyihdwixnnvesbgesjc.supabase.co";
  const SUPABASE_KEY = "sb_publishable_wKLwFZ3IOlS52mGxwxeOZQ_m2h4nSCJ";

  const res = await fetch(`${SUPABASE_URL}/rest/v1/bot_settings?id=eq.1`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_KEY,
      'Authorization': `Bearer ${SUPABASE_KEY}`,
      'Prefer': 'return=representation'
    },
    body: JSON.stringify({ price, stock })
  });
  return res.json();
}

// Xabarlarni qayta ishlash
async function handleUpdate(update) {
  const message = update.message;
  if (!message || !message.text) return;

  const chatId = message.chat.id;
  const userId = message.from.id;
  const text   = message.text.trim();

  // /start
  if (text === '/start') {
    await sendMessageWithButton(
      chatId,
      "Assalomu alaykum! Professional taroq sotib olish uchun quyidagi tugmani bosing:",
      WEB_APP_URL
    );
    return;
  }

  // /id
  if (text === '/id') {
    await sendMessage(chatId, `Sizning ID raqamingiz: <code>${userId}</code>`);
    return;
  }

  // /sozlash narx soni  (faqat admin uchun)
  if (text.startsWith('/sozlash')) {
    if (String(userId) !== String(ADMIN_ID)) {
      await sendMessage(chatId, "Siz admin emassiz! ❌");
      return;
    }
    const args = text.split(/\s+/);
    if (args.length !== 3) {
      await sendMessage(chatId,
        "Xato format! ⚠️\nIshlatish: <code>/sozlash [narx] [soni]</code>\nMisol: <code>/sozlash 80000 100</code>"
      );
      return;
    }
    const narx = parseInt(args[1]);
    const soni = parseInt(args[2]);
    if (isNaN(narx) || isNaN(soni)) {
      await sendMessage(chatId, "Narx va soni raqam bo'lishi kerak! ❌");
      return;
    }
    try {
      await updateSupabaseSettings(narx, soni);
      await sendMessage(chatId,
        `✅ Ma'lumotlar yangilandi!\n💰 Narx: <b>${narx.toLocaleString('uz-UZ')}</b> so'm\n📦 Qoldiq: <b>${soni}</b> dona`
      );
    } catch (e) {
      await sendMessage(chatId, `Xatolik yuz berdi: ${e.message}`);
    }
    return;
  }
}

// Long-polling sikli
async function startPolling() {
  console.log("🤖 Telegram bot polling boshlandi...");
  while (true) {
    try {
      const res = await fetch(
        `https://api.telegram.org/bot${BOT_TOKEN}/getUpdates?offset=${offset}&timeout=30`
      );
      const data = await res.json();

      if (data.ok && data.result.length > 0) {
        for (const update of data.result) {
          offset = update.update_id + 1;
          handleUpdate(update).catch(console.error);
        }
      }
    } catch (err) {
      console.error("Polling xatosi:", err.message);
      await new Promise(r => setTimeout(r, 3000)); // 3 soniya kutib qayta urinadi
    }
  }
}

startPolling();
