import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORT = Number(process.env.PORT) || 3000;
const CHAT_ID_PATTERN = /^-?[0-9]+$|^@[a-zA-Z0-9_]{5,32}$/;
const SECURE_TOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function loadFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      return {
        projectId: parsed.projectId || process.env.FIREBASE_PROJECT_ID || 'intense-nomad-7hl8x',
        firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
      };
    }
  } catch {
    // Fallback below
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID || 'intense-nomad-7hl8x',
    firestoreDatabaseId: '(default)',
  };
}

const { projectId: FIREBASE_PROJECT_ID, firestoreDatabaseId: FIREBASE_DATABASE_ID } =
  loadFirebaseConfig();

let cachedCerts: Record<string, string> = {};
let cachedCertsExpiryMs = 0;

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedCertsExpiryMs && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const res = await fetch(SECURE_TOKEN_CERTS_URL);
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase verification certificates');
  }
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await res.json()) as Record<string, string>;
  cachedCertsExpiryMs = now + Math.max(60, maxAgeSec) * 1000;
  return cachedCerts;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const json = Buffer.from(padded, 'base64').toString('utf-8');
  return JSON.parse(json) as T;
}

async function verifyFirebaseIdToken(
  token: string
): Promise<{ uid: string; username: string; email: string }> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token format');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token header');
  }

  const certs = await getGoogleSecureTokenCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown signing key');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = Buffer.from(sigB64.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  if (!verifier.verify(cert, sigBuf)) {
    throw new Error('Invalid token signature');
  }

  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    firebase?: { sign_in_provider?: string };
  }>(payloadB64);

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Token audience mismatch');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Token issuer mismatch');
  }
  if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (typeof payload.iat === 'number' && payload.iat > nowSec + 300) {
    throw new Error('Token issued in the future');
  }
  if (payload.firebase?.sign_in_provider !== 'password') {
    throw new Error('Username and password authentication required');
  }

  const userDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_PROJECT_ID
  )}/databases/${encodeURIComponent(FIREBASE_DATABASE_ID)}/documents/users/${encodeURIComponent(
    payload.sub
  )}`;
  const userRes = await fetch(userDocUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!userRes.ok) {
    throw new Error('Username account not provisioned');
  }
  const userDoc = (await userRes.json()) as {
    fields?: {
      username?: { stringValue?: string };
      authProvider?: { stringValue?: string };
      active?: { booleanValue?: boolean };
    };
  };
  if (userDoc.fields?.active?.booleanValue === false) {
    throw new Error('Account is inactive');
  }

  const email = payload.email || '';
  const username =
    userDoc.fields?.username?.stringValue ||
    (email.includes('@') ? email.split('@')[0] : payload.sub);

  return { uid: payload.sub, username, email };
}

async function requireFirebaseAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({
      ok: false,
      configured: Boolean(getBotToken()),
      error: 'กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียนก่อนเรียกใช้งาน API',
    });
    return;
  }

  try {
    await verifyFirebaseIdToken(match[1].trim());
    next();
  } catch {
    res.status(401).json({
      ok: false,
      configured: Boolean(getBotToken()),
      error: 'โทเคนยืนยันตัวตนไม่ถูกต้องหรือหมดอายุ กรุณารีเฟรชหน้าจอแล้วลองใหม่',
    });
  }
}

interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}

interface TelegramChat {
  id: number;
  title?: string;
  username?: string;
  type: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: { chat?: TelegramChat };
  my_chat_member?: { chat?: TelegramChat };
  channel_post?: { chat?: TelegramChat };
}

function getBotToken(): string {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

async function callTelegramApi<T>(
  token: string,
  method: string,
  payload?: Record<string, unknown>
): Promise<TelegramApiResponse<T>> {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const res = await fetch(url, {
    method: payload ? 'POST' : 'GET',
    headers: payload ? { 'Content-Type': 'application/json' } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const data = (await res.json()) as TelegramApiResponse<T>;
  return data;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Check if TELEGRAM_BOT_TOKEN is configured on the server
  app.get('/api/telegram/bot-info', async (_req: Request, res: Response) => {
    const token = getBotToken();
    if (!token) {
      res.json({ configured: false, botUsername: null, botName: null });
      return;
    }

    try {
      const tg = await callTelegramApi<{ id: number; first_name: string; username?: string }>(
        token,
        'getMe'
      );
      if (!tg.ok || !tg.result) {
        res.json({
          configured: false,
          botUsername: null,
          botName: null,
          error: tg.description || 'ไม่สามารถเชื่อมต่อ Telegram Bot API ได้',
        });
        return;
      }
      res.json({
        configured: true,
        botUsername: tg.result.username || null,
        botName: tg.result.first_name || null,
      });
    } catch {
      res.status(502).json({
        configured: false,
        botUsername: null,
        botName: null,
        error: 'เกิดข้อผิดพลาดในการเชื่อมต่อ Telegram API',
      });
    }
  });

  // Discover Telegram groups that the bot has received updates from (authenticated staff only)
  app.get('/api/telegram/discover-groups', requireFirebaseAuth, async (_req: Request, res: Response) => {
    const token = getBotToken();
    if (!token) {
      res.status(400).json({
        configured: false,
        groups: [],
        error: 'ยังไม่ได้ตั้งค่า TELEGRAM_BOT_TOKEN ใน Secrets ของระบบ',
      });
      return;
    }

    try {
      const tg = await callTelegramApi<TelegramUpdate[]>(token, 'getUpdates', {
        limit: 100,
        allowed_updates: ['message', 'my_chat_member', 'channel_post'],
      });

      if (!tg.ok || !Array.isArray(tg.result)) {
        res.status(400).json({
          configured: true,
          groups: [],
          error: tg.description || 'ไม่สามารถดึงรายการกลุ่มจาก Telegram ได้',
        });
        return;
      }

      const groupMap = new Map<
        string,
        { chatId: string; title: string; type: string; username?: string }
      >();

      for (const upd of tg.result) {
        const chats = [upd.message?.chat, upd.my_chat_member?.chat, upd.channel_post?.chat];
        for (const c of chats) {
          if (!c) continue;
          if (c.type === 'group' || c.type === 'supergroup' || c.type === 'channel') {
            const idStr = String(c.id);
            groupMap.set(idStr, {
              chatId: idStr,
              title: c.title || `กลุ่ม (${idStr})`,
              type: c.type,
              username: c.username,
            });
          }
        }
      }

      res.json({
        configured: true,
        groups: Array.from(groupMap.values()),
      });
    } catch {
      res.status(502).json({
        configured: true,
        groups: [],
        error: 'ไม่สามารถติดต่อ Telegram API เพื่อค้นหากลุ่มได้',
      });
    }
  });

  // Send a message to a classroom's Telegram group (authenticated staff only)
  app.post('/api/telegram/send', requireFirebaseAuth, async (req: Request, res: Response) => {
    const body = (req.body || {}) as { chatId?: unknown; text?: unknown };
    const chatId = typeof body.chatId === 'string' ? body.chatId.trim() : '';
    const text = typeof body.text === 'string' ? body.text.trim() : '';

    if (!chatId || !CHAT_ID_PATTERN.test(chatId)) {
      res.status(400).json({
        ok: false,
        configured: Boolean(getBotToken()),
        error: 'รูปแบบ Telegram Chat ID ไม่ถูกต้อง (ตัวอย่างเช่น -1001234567890)',
      });
      return;
    }
    if (!text || text.length > 4000) {
      res.status(400).json({
        ok: false,
        configured: Boolean(getBotToken()),
        error: 'ข้อความแจ้งเตือนต้องมีความยาว 1–4,000 ตัวอักษร',
      });
      return;
    }

    const token = getBotToken();
    if (!token) {
      res.json({
        ok: false,
        configured: false,
        reason: 'BOT_NOT_CONFIGURED',
      });
      return;
    }

    try {
      const tg = await callTelegramApi<{ message_id: number }>(token, 'sendMessage', {
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      });

      if (!tg.ok || !tg.result) {
        res.status(400).json({
          ok: false,
          configured: true,
          error: tg.description || 'Telegram ปฏิเสธการส่งข้อความ (โปรดตรวจสอบสิทธิ์บอทในกลุ่ม)',
        });
        return;
      }

      res.json({
        ok: true,
        configured: true,
        messageId: String(tg.result.message_id),
      });
    } catch {
      res.status(502).json({
        ok: false,
        configured: true,
        error: 'เกิดข้อผิดพลาดในการเชื่อมต่อ Telegram API',
      });
    }
  });

  const httpServer = http.createServer(app);
  const disableHmr = process.env.DISABLE_HMR === 'true';

  // Mount Vite middleware in development or serve static build in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: disableHmr ? false : true,
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    // When HMR is disabled, Vite 8 still injects /@vite/client with a fallback hmrPort (24678)
    // and attempts `new WebSocket("wss://<host>:24678/...")`, which fails behind HTTPS proxies.
    // Serve the transformed /@vite/client exports without starting the WebSocket transport.
    if (disableHmr) {
      let cachedNoopViteClient: string | null = null;
      app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
        try {
          if (!cachedNoopViteClient) {
            const transformed = await vite.transformRequest('/@vite/client');
            if (!transformed?.code) {
              next();
              return;
            }
            cachedNoopViteClient = transformed.code
              .replace(/const\s+hmrPort\s*=\s*\d+\s*;/, 'const hmrPort = null;')
              .replace(
                /let\s+wsTransport\s*=\s*createWebSocketModuleRunnerTransport\(\{[\s\S]*?\}\);/,
                'let wsTransport = { async connect({ onMessage }) { onMessage({ type: "connected" }); }, async disconnect() {}, send() {} };'
              );
          }
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.send(cachedNoopViteClient);
        } catch (err) {
          next(err);
        }
      });

      // Fallback WebSocket upgrade handler if any cached browser tab still opens a vite-hmr socket.
      httpServer.on('upgrade', (req, socket) => {
        const protocolHeader = String(req.headers['sec-websocket-protocol'] || '');
        const keyHeader = String(req.headers['sec-websocket-key'] || '');
        if (!protocolHeader.includes('vite-hmr') || !keyHeader) {
          socket.destroy();
          return;
        }
        const acceptKey = crypto
          .createHash('sha1')
          .update(`${keyHeader}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
          .digest('base64');
        socket.write(
          [
            'HTTP/1.1 101 Switching Protocols',
            'Upgrade: websocket',
            'Connection: Upgrade',
            `Sec-WebSocket-Accept: ${acceptKey}`,
            'Sec-WebSocket-Protocol: vite-hmr',
            '',
            '',
          ].join('\r\n')
        );
        const hello = Buffer.from(JSON.stringify({ type: 'connected' }), 'utf-8');
        socket.write(Buffer.concat([Buffer.from([0x81, hello.length]), hello]));
        socket.on('data', (chunk) => {
          if (chunk.length > 0) {
            const opcode = chunk[0] & 0x0f;
            if (opcode === 0x08) {
              socket.end(Buffer.from([0x88, 0x00]));
            } else if (opcode === 0x09) {
              socket.write(Buffer.from([0x8a, 0x00]));
            }
          }
        });
        socket.on('error', () => {
          // Ignore client socket teardown
        });
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Dhammakhosit Attendance Server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
