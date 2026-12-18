import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Security headers across all responses (preserving iframe preview compatibility)
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=(self)');
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  // Reject any unknown /api/* routes with structured 404 JSON
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found' });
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
