require('dotenv').config();
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const TelegramBot = require('node-telegram-bot-api');
const pool = require('./db'); // MySQL connection
const { promisify } = require('util');

// Load environment variables
const BOT_TOKEN = process.env.BOT_TOKEN;
const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

if (!BOT_TOKEN) {
  console.error('Error: BOT_TOKEN not set in .env');
  process.exit(1);
}

// Ensure uploads folder exists
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Initialize bot
const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// ----------------- Session helpers -----------------
async function getSession(telegramId) {
  const [rows] = await pool.execute('SELECT stage, data FROM sessions WHERE telegram_id = ?', [telegramId]);
  if (!rows || rows.length === 0) return null;
  return {
    stage: rows[0].stage,
    data: rows[0].data ? JSON.parse(rows[0].data) : {}
  };
}

async function upsertSession(telegramId, stage, dataObj) {
  const dataJson = JSON.stringify(dataObj || {});
  const sql = `
    INSERT INTO sessions (telegram_id, stage, data)
    VALUES (?, ?, ?)
    ON DUPLICATE KEY UPDATE stage = VALUES(stage), data = VALUES(data), updated_at = CURRENT_TIMESTAMP
  `;
  await pool.execute(sql, [telegramId, stage, dataJson]);
}

async function deleteSession(telegramId) {
  await pool.execute('DELETE FROM sessions WHERE telegram_id = ?', [telegramId]);
}

// ----------------- Helper functions -----------------
function isGreeting(text = '') {
  const t = String(text).trim().toLowerCase();
  return t === 'hi' || t === 'hello' || t === '/start';
}

function isNumericString(str) {
  return /^\d+$/.test(str);
}

function isValidEmail(str) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str);
}

// Download image from URL
async function downloadToFile(url, localPath) {
  const response = await axios.get(url, { responseType: 'stream' });
  const writer = fs.createWriteStream(localPath);
  response.data.pipe(writer);
  return new Promise((resolve, reject) => {
    writer.on('finish', resolve);
    writer.on('error', reject);
  });
}

// Get Telegram file URL
async function getTelegramFileUrl(fileId) {
  const file = await bot.getFile(fileId);
  return `https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`;
}

// Save final user data
async function saveUserData(telegramId, payload) {
  const sql = `INSERT INTO user_data (telegram_id, ward, street, state, email, image_file_id, image_local_path)
               VALUES (?, ?, ?, ?, ?, ?, ?)`;
  const params = [
    telegramId,
    payload.ward,
    payload.street,
    payload.state,
    payload.email,
    payload.image_file_id,
    payload.image_local_path || null
  ];
  await pool.execute(sql, params);
}

// ----------------- Bot Handlers -----------------
async function startFlow(chatId, telegramId) {
  await upsertSession(telegramId, 'awaiting_image', {});
  return bot.sendMessage(chatId, "👋 Hi! Please upload an image first (send a photo). You can cancel anytime with /cancel.");
}

async function cancelFlow(chatId, telegramId) {
  await deleteSession(telegramId);
  return bot.sendMessage(chatId, "✅ Your session has been cancelled. Send /start or type 'hi' to begin again.");
}

bot.onText(/\/start/, msg => startFlow(msg.chat.id, msg.from.id));
bot.onText(/\/cancel/, msg => cancelFlow(msg.chat.id, msg.from.id));

bot.on('message', async (msg) => {
  try {
    const chatId = msg.chat.id;
    const tgId = msg.from.id;
    const text = msg.text ? msg.text.trim() : '';

    if (text && isGreeting(text) && text !== '/start') {
      return startFlow(chatId, tgId);
    }

    let session = await getSession(tgId);

    // Handle photo
    if (msg.photo && msg.photo.length > 0) {
      if (!session) {
        session = { stage: 'awaiting_image', data: {} };
        await upsertSession(tgId, session.stage, session.data);
      }

      const fileObj = msg.photo[msg.photo.length - 1]; // best quality
      const fileId = fileObj.file_id;
      session.data.image_file_id = fileId;
      session.stage = 'ward';
      await upsertSession(tgId, session.stage, session.data);

      return bot.sendMessage(chatId, "📎 Image received. Now please enter the *Ward number* (numeric).", { parse_mode: 'Markdown' });
    }

    if (!session) {
      if (text) return bot.sendMessage(chatId, "Send /start or type 'hi' to begin. I'll first ask you to upload an image.");
      return;
    }

    const stage = session.stage;

    if (stage === 'awaiting_image') {
      return bot.sendMessage(chatId, "Please upload an image first (send a photo). You can cancel with /cancel.");
    }

    if (!text) {
      return bot.sendMessage(chatId, "Please send text for this step. If you want to cancel send /cancel.");
    }

    // ----------------- Stages -----------------
    if (stage === 'ward') {
      if (!isNumericString(text)) return bot.sendMessage(chatId, "⚠️ Ward must be a number.");
      session.data.ward = text;
      session.stage = 'street';
      await upsertSession(tgId, session.stage, session.data);
      return bot.sendMessage(chatId, "Please enter the *Street name*.", { parse_mode: 'Markdown' });
    }

    if (stage === 'street') {
      session.data.street = text;
      session.stage = 'state';
      await upsertSession(tgId, session.stage, session.data);
      return bot.sendMessage(chatId, "Please enter the *State*.", { parse_mode: 'Markdown' });
    }

    if (stage === 'state') {
      session.data.state = text;
      session.stage = 'email';
      await upsertSession(tgId, session.stage, session.data);
      return bot.sendMessage(chatId, "Finally, please enter your *Email address*.", { parse_mode: 'Markdown' });
    }

    if (stage === 'email') {
      if (!isValidEmail(text)) return bot.sendMessage(chatId, "⚠️ Invalid email. Please enter a valid email.");
      session.data.email = text;

      const working = await bot.sendMessage(chatId, "Saving your data ⏳...");

      const payload = { ...session.data };

      // Download image locally
      try {
        const fileUrl = await getTelegramFileUrl(payload.image_file_id);
        const ext = path.extname(new URL(fileUrl).pathname) || '.jpg';
        const filename = `${payload.image_file_id.replace(/[^a-zA-Z0-9_-]/g, '_')}${ext}`;
        const fullLocalPath = path.join(UPLOAD_DIR, filename);
        await downloadToFile(fileUrl, fullLocalPath);
        payload.image_local_path = fullLocalPath;
      } catch (err) {
        console.error('Image download failed:', err);
      }

      await saveUserData(tgId, payload);
      await deleteSession(tgId);

      await bot.editMessageText('✅ Your data has been saved successfully!', {
        chat_id: chatId,
        message_id: working.message_id
      });

      await bot.sendMessage(chatId, `Summary:\n• Ward: ${payload.ward}\n• Street: ${payload.street}\n• State: ${payload.state}\n• Email: ${payload.email}\n'}`);

      return;
    }

    // fallback
    await deleteSession(tgId);
    return bot.sendMessage(chatId, "Session reset. Send /start or type 'hi' to begin again.");

  } catch (err) {
    console.error('Error:', err);
    if (msg && msg.chat && msg.chat.id) {
      await bot.sendMessage(msg.chat.id, "⚠️ Server error. Try again or /cancel.");
    }
  }
});

// Graceful shutdown
process.on('SIGINT', async () => {
  try { await pool.end(); } catch (e) {}
  process.exit(0);
});
