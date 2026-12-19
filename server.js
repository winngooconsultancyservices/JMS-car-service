/**
 * JMS Car Service — Website & Automatic WhatsApp Enquiry Server
 * Zero external dependencies (pure Node.js)
 *
 * Serves the 4-page website AND handles POST /api/enquiry to automatically
 * deliver customer enquiries to WhatsApp (+91 99627 89359) in the background.
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;

/* --------------------------------------------------------------------------
   1. Lightweight .env Loader (No external packages needed)
   -------------------------------------------------------------------------- */
function loadEnv(overwrite = false) {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key && (overwrite || !(key in process.env))) {
      process.env[key] = val;
    }
  }
}

loadEnv();

const PORT = Number(process.env.PORT || 8090);
function getWhatsappTo() {
  return (process.env.WHATSAPP_TO || '919962789359').replace(/\D/g, '');
}
function getProvider() {
  return (process.env.WHATSAPP_PROVIDER || 'callmebot').toLowerCase().trim();
}

/* --------------------------------------------------------------------------
   2. HTTPS Helper
   -------------------------------------------------------------------------- */
function httpsRequest(urlStr, options = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const reqOpts = {
      hostname: url.hostname,
      port: url.port || 443,
      path: url.pathname + url.search,
      method: options.method || 'GET',
      headers: options.headers || {},
      timeout: 15000
    };

    const req = https.request(reqOpts, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
    });

    req.on('timeout', () => {
      req.destroy(new Error('WhatsApp provider request timed out'));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

/* --------------------------------------------------------------------------
   3. Automatic WhatsApp Delivery Providers
   -------------------------------------------------------------------------- */
function formatWhatsAppMessage(entry) {
  const lines = [
    '*New Car Service Enquiry — JMS Car Service*',
    `Ref: ${entry.bookingRef}`,
    `Time: ${entry.timestamp}`,
    '',
    `Name: ${entry.name}`,
    `Phone: ${entry.phone}`,
    entry.email ? `Email: ${entry.email}` : null,
    entry.vehicle ? `Car Make & Model: ${entry.vehicle}` : null,
    `Service Needed: ${entry.service}`,
    entry.date ? `Preferred Date: ${entry.date}` : null,
    entry.notes ? `Message: ${entry.notes}` : null,
    `Source: ${entry.source}`
  ].filter(Boolean);

  return lines.join('\n');
}

async function sendWhatsAppNotification(entry) {
  loadEnv(true);
  const WHATSAPP_TO = getWhatsappTo();
  const PROVIDER = getProvider();
  const text = formatWhatsAppMessage(entry);

  // Provider A: CallMeBot (Free, 1-minute setup for direct alerts to your WhatsApp)
  if (PROVIDER === 'callmebot') {
    const apiKey = (process.env.CALLMEBOT_API_KEY || '').trim();
    if (!apiKey) {
      return { delivered: false, reason: 'CALLMEBOT_API_KEY is not configured in .env' };
    }
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(WHATSAPP_TO)}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(apiKey)}`;
    const res = await httpsRequest(url, { method: 'GET' });
    const ok = res.statusCode >= 200 && res.statusCode < 300 && !/error|invalid/i.test(res.body);
    return { delivered: ok, provider: 'callmebot', statusCode: res.statusCode, response: res.body.slice(0, 200) };
  }

  // Provider B: Meta Official WhatsApp Cloud API
  if (PROVIDER === 'meta') {
    const token = (process.env.META_ACCESS_TOKEN || '').trim();
    const phoneNumberId = (process.env.META_PHONE_NUMBER_ID || '').trim();
    const templateName = (process.env.META_TEMPLATE_NAME || '').trim();

    if (!token || !phoneNumberId) {
      return { delivered: false, reason: 'META_ACCESS_TOKEN or META_PHONE_NUMBER_ID is not configured in .env' };
    }

    const payloadObj = templateName
      ? {
          messaging_product: 'whatsapp',
          to: WHATSAPP_TO,
          type: 'template',
          template: {
            name: templateName,
            language: { code: process.env.META_TEMPLATE_LANG || 'en' },
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: entry.bookingRef },
                  { type: 'text', text: entry.name },
                  { type: 'text', text: entry.phone },
                  { type: 'text', text: entry.vehicle || 'Not specified' },
                  { type: 'text', text: entry.service },
                  { type: 'text', text: entry.date || 'Flexible' },
                  { type: 'text', text: entry.notes || 'None' }
                ]
              }
            ]
          }
        }
      : {
          messaging_product: 'whatsapp',
          to: WHATSAPP_TO,
          type: 'text',
          text: { body: text }
        };

    const payload = JSON.stringify(payloadObj);
    const res = await httpsRequest(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        }
      },
      payload
    );
    const ok = res.statusCode >= 200 && res.statusCode < 300;
    return { delivered: ok, provider: 'meta', statusCode: res.statusCode, response: res.body.slice(0, 240) };
  }

  // Provider C: Twilio WhatsApp API
  if (PROVIDER === 'twilio') {
    const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
    const authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
    const fromNum = (process.env.TWILIO_WHATSAPP_FROM || 'whatsapp:+14155238886').trim();

    if (!sid || !authToken) {
      return { delivered: false, reason: 'TWILIO_ACCOUNT_SID or TWILIO_AUTH_TOKEN is not configured in .env' };
    }

    const params = new URLSearchParams({
      From: fromNum.startsWith('whatsapp:') ? fromNum : `whatsapp:${fromNum}`,
      To: `whatsapp:+${WHATSAPP_TO}`,
      Body: text
    }).toString();

    const auth = Buffer.from(`${sid}:${authToken}`).toString('base64');
    const res = await httpsRequest(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(params)
        }
      },
      params
    );
    const ok = res.statusCode >= 200 && res.statusCode < 300;
    return { delivered: ok, provider: 'twilio', statusCode: res.statusCode, response: res.body.slice(0, 240) };
  }

  return { delivered: false, reason: `Unknown WHATSAPP_PROVIDER: ${PROVIDER}` };
}

/* --------------------------------------------------------------------------
   4. Local Failsafe Lead Storage
   -------------------------------------------------------------------------- */
function saveEnquiryLocally(entry) {
  const dataDir = path.join(ROOT, 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const logFile = path.join(dataDir, 'enquiries.jsonl');
  fs.appendFileSync(logFile, JSON.stringify(entry) + '\n', 'utf8');
}

/* --------------------------------------------------------------------------
   5. HTTP Server (Static Site + POST /api/enquiry)
   -------------------------------------------------------------------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

const BLOCKED_PREFIXES = ['/data/', '/.env', '/server.js', '/.gitignore'];

function sendJSON(res, statusCode, obj) {
  const payload = JSON.stringify(obj);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload)
  });
  res.end(payload);
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);

  // API Endpoint: POST /api/enquiry
  if (req.method === 'POST' && urlPath === '/api/enquiry') {
    try {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim().slice(0, 120);
      const phone = String(body.phone || '').trim().slice(0, 40);
      const email = String(body.email || '').trim().slice(0, 120);
      const vehicle = String(body.vehicle || '').trim().slice(0, 120);
      const service = String(body.service || '').trim().slice(0, 120);
      const date = String(body.date || '').trim().slice(0, 40);
      const notes = String(body.notes || '').trim().slice(0, 1000);
      const source = String(body.source || 'Website Enquiry Form').trim().slice(0, 80);

      if (!name || phone.replace(/\D/g, '').length < 10 || !service) {
        return sendJSON(res, 400, {
          ok: false,
          error: 'Please enter your full name, a valid 10-digit mobile number, and select a service.'
        });
      }

      const bookingRef = 'JMS-' + Math.floor(1000 + Math.random() * 9000);
      const timestamp = new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short'
      });

      loadEnv(true);
      const WHATSAPP_TO = getWhatsappTo();
      const PROVIDER = getProvider();

      const entry = {
        bookingRef,
        timestamp,
        name,
        phone,
        email,
        vehicle,
        service,
        date,
        notes,
        source,
        whatsappTo: `+${WHATSAPP_TO}`
      };

      // Always persist enquiry locally first so no lead is ever lost
      saveEnquiryLocally(entry);

      // Automatically send WhatsApp message in the background
      let waResult;
      try {
        waResult = await sendWhatsAppNotification(entry);
      } catch (err) {
        waResult = { delivered: false, reason: err.message };
      }

      if (waResult.delivered) {
        console.log(`[WhatsApp SENT -> +${WHATSAPP_TO}] ${bookingRef} | ${name} (${phone}) | ${service}`);
      } else {
        console.log(`[Enquiry SAVED | WhatsApp pending] ${bookingRef} | ${name} (${phone}) | ${waResult.reason || waResult.response}`);
      }

      return sendJSON(res, 200, {
        ok: true,
        bookingRef,
        whatsappDelivered: Boolean(waResult.delivered),
        provider: PROVIDER
      });
    } catch (err) {
      return sendJSON(res, 400, { ok: false, error: err.message || 'Could not process request.' });
    }
  }

  // Static Website Serving
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain' });
    return res.end('Method Not Allowed');
  }

  const lowerPath = urlPath.toLowerCase();
  if (BLOCKED_PREFIXES.some((prefix) => lowerPath === prefix || lowerPath.startsWith(prefix))) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  const relPath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const safeFullPath = path.resolve(ROOT, relPath);
  if (!safeFullPath.startsWith(path.resolve(ROOT))) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  fs.readFile(safeFullPath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not Found');
    }
    const ext = path.extname(safeFullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    if (req.method === 'HEAD') return res.end();
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`JMS Car Service server running at http://localhost:${PORT}`);
  console.log(`Automatic WhatsApp alerts target: +${getWhatsappTo()} (provider: ${getProvider()})`);
});
