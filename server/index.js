import express from 'express';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { HttpError } from './utils.js';
import { seedIfEmpty } from './seed.js';
import authRouter from './routes/auth.js';
import { companyRouter, usersRouter } from './routes/company.js';
import categoriesRouter from './routes/categories.js';
import suppliersRouter from './routes/suppliers.js';
import productsRouter from './routes/products.js';
import movementsRouter from './routes/movements.js';
import dashboardRouter from './routes/dashboard.js';
import reportsRouter from './routes/reports.js';
import notificationsRouter from './routes/notifications.js';
import searchRouter from './routes/search.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Basic same-origin protection against CSRF for state-changing API requests.
app.use('/api', (req, _res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const origin = req.headers.origin;
    if (origin) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== req.headers.host) {
          return next(new HttpError(403, 'Origine non autorisée.'));
        }
      } catch {
        return next(new HttpError(403, 'Origine non autorisée.'));
      }
    }
  }
  return next();
});

app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());

// Compression gzip des réponses JSON (utile surtout pour l’accès distant via tunnel).
app.use('/api', (req, res, next) => {
  if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next();
  res.json = (body) => {
    if (res.headersSent) return res;
    const buf = Buffer.from(JSON.stringify(body));
    if (buf.length < 1024) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Length', String(buf.length));
      return res.end(req.method === 'HEAD' ? undefined : buf);
    }
    const gz = zlib.gzipSync(buf, { level: 6 });
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Length', String(gz.length));
    return res.end(req.method === 'HEAD' ? undefined : gz);
  };
  return next();
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 10000 : 80,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Trop de tentatives. Veuillez réessayer dans quelques minutes.' },
});
app.use(['/api/auth/login', '/api/auth/register', '/api/auth/forgot-password', '/api/auth/reset-password'], authLimiter);

app.get('/api/health', (_req, res) => res.json({ ok: true, name: 'StockPilot API', time: new Date().toISOString() }));

app.use('/api/auth', authRouter);
app.use('/api/company', companyRouter);
app.use('/api/users', usersRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/products', productsRouter);
app.use('/api/movements', movementsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/search', searchRouter);

app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Ressource introuvable.')));

// Serve the production build when available
const distDir = path.join(__dirname, '..', 'dist');
const indexHtml = path.join(distDir, 'index.html');
if (fs.existsSync(indexHtml)) {
  // Fichiers PWA : pas de cache long, pour que le service worker et le manifeste se mettent à jour vite.
  const pwaFiles = {
    '/sw.js': { file: 'sw.js', type: 'application/javascript; charset=utf-8' },
    '/manifest.webmanifest': { file: 'manifest.webmanifest', type: 'application/manifest+json; charset=utf-8' },
    '/offline.html': { file: 'offline.html', type: 'text/html; charset=utf-8' },
  };
  app.get(Object.keys(pwaFiles), (req, res, next) => {
    const entry = pwaFiles[req.path];
    if (!entry) return next();
    const filePath = path.join(distDir, entry.file);
    if (!fs.existsSync(filePath)) return next();
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    if (entry.file === 'sw.js') res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Content-Type', entry.type);
    return res.sendFile(filePath);
  });

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next();
    if (!req.path.startsWith('/assets/')) return next();
    let rel;
    try {
      rel = decodeURIComponent(req.path.slice(1));
    } catch {
      return next();
    }
    if (rel.includes('..') || rel.includes('\\') || rel.includes('\0')) return next();
    const types = {
      '.js': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.json': 'application/json; charset=utf-8',
    };
    const type = types[path.extname(rel).toLowerCase()];
    if (!type) return next();
    const gzPath = path.join(distDir, `${rel}.gz`);
    fs.stat(gzPath, (err, st) => {
      if (err || !st.isFile()) return next();
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Type', type);
      res.setHeader('Content-Length', String(st.size));
      res.setHeader('Cache-Control', 'public, max-age=3600');
      if (req.method === 'HEAD') return res.end();
      const stream = fs.createReadStream(gzPath);
      stream.on('error', () => res.destroy());
      return stream.pipe(res);
    });
  });
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(indexHtml);
    }
    return next();
  });
} else {
  app.get('/', (_req, res) => {
    res
      .status(200)
      .type('text/plain')
      .send("StockPilot API en cours d'exécution. Lancez `npm run dev` (frontend Vite sur le port 5173) ou `npm run build && npm start`.");
  });
}

// Central error handler
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Données trop volumineuses (image limitée à 2 Mo).' });
  }
  if (typeof err?.code === 'string' && (err.code.startsWith('SQLITE_CONSTRAINT') || err.code.startsWith('23'))) {
    return res.status(409).json({ error: 'Opération refusée : contrainte de données non respectée.' });
  }
  if (err instanceof SyntaxError && err.status === 400) {
    return res.status(400).json({ error: 'Corps de requête JSON invalide.' });
  }
  console.error('[StockPilot] Erreur serveur :', err);
  return res.status(500).json({ error: 'Une erreur interne est survenue. Veuillez réessayer.' });
});

seedIfEmpty();

export { app };
export default app;

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`StockPilot API prête sur http://localhost:${PORT}`);
  });
}
