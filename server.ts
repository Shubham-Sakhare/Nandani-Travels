import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { initializeDatabase } from './server/db.ts';
import { startReminderScheduler } from './server/reminders.ts';
import { apiRouter } from './server/routes.ts';

const VEHICLE_UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads', 'vehicles');
const SAFE_UPLOAD_FILENAME = /^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/;
const EXT_MIME_MAP: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

async function startServer() {
  initializeDatabase();
  startReminderScheduler();
  fs.mkdirSync(VEHICLE_UPLOADS_DIR, { recursive: true });

  const backupDir = path.resolve(process.cwd(), 'data', 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const createDatabaseBackup = () => {
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(path.resolve(process.cwd(), 'data', 'nandini_travel.db'), path.join(backupDir, `nandini-travel-${stamp}.db`));
      const backups = fs.readdirSync(backupDir).filter((name) => name.endsWith('.db')).sort();
      for (const oldName of backups.slice(0, Math.max(0, backups.length - 30))) {
        fs.unlinkSync(path.join(backupDir, oldName));
      }
    } catch (err) {
      console.error('Database backup failed:', err);
    }
  };
  createDatabaseBackup();
  setInterval(createDatabaseBackup, 24 * 60 * 60 * 1000).unref();

  const app = express();
  const PORT = 3000;

  const rateBuckets = new Map<string, { count: number; resetAt: number }>();
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use('/api', (req, res, next) => {
    const now = Date.now();
    const key = `${req.ip}:${req.path}`;
    const bucket = rateBuckets.get(key);
    const isSensitive = req.path.includes('/auth/') || req.path === '/bookings' || req.path === '/contact';
    const limit = isSensitive ? 20 : 120;
    const windowMs = 60 * 1000;

    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= limit) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Please try again in a minute.' });
    }
    bucket.count += 1;
    return next();
  });

  app.use(
    express.json({
      limit: '8mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'Nandini Travel API' });
  });

  app.get('/uploads/vehicles/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!SAFE_UPLOAD_FILENAME.test(filename)) {
      return res.status(400).json({ error: 'Invalid file name.' });
    }
    const resolved = path.resolve(VEHICLE_UPLOADS_DIR, filename);
    if (!resolved.startsWith(VEHICLE_UPLOADS_DIR + path.sep)) {
      return res.status(403).json({ error: 'Access denied.' });
    }
    if (!fs.existsSync(resolved)) {
      return res.status(404).json({ error: 'Image not found.' });
    }
    const ext = path.extname(filename).toLowerCase();
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Type', EXT_MIME_MAP[ext] || 'application/octet-stream');
    return res.sendFile(resolved);
  });

  app.use('/api', apiRouter);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nandini Travel platform running at http://localhost:${PORT}`);
  });
}

startServer();
