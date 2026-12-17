import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  buildDeliveryAndHelpReplyMessage,
  buildHowToOrderGuideMessage,
  buildTargetedPriceReplyMessage,
  buildWelcomeAssistReplyMessage,
  buildWhatsAppCatalogMessage,
  computeCouponDiscountForOrder,
  computeDeliveryChargeForDistrict,
  parseWhatsAppOrderMessage,
  type CatalogProductLite,
  type CouponLite,
  type DeliveryZoneLite,
  type ParsedChatOrderItem,
} from './src/lib/whatsappChatOrderParser.ts';
import { SEED_COUPONS, SEED_PRODUCTS, SEED_SETTINGS } from './src/data/seedCatalog.ts';

const execFileAsync = promisify(execFile);

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const BOOTSTRAPPED_ADMIN_EMAIL = 'naimurrahmannrh313@gmail.com';
const PAYMENT_SIGNING_SECRET =
  process.env.PAYMENT_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const firebaseAdminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(firebaseAdminApp);
const adminDb = getFirestore(firebaseAdminApp, firebaseConfig.firestoreDatabaseId);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Simple sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const recent = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    recent.push(now);
    rateBuckets.set(key, recent);
    next();
  };
}

interface AuthedRequest extends Request {
  user?: DecodedIdToken;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  try {
    const token = header.slice('Bearer '.length).trim();
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  await requireAuth(req, res, async () => {
    if (
      req.user?.email_verified &&
      req.user.email === BOOTSTRAPPED_ADMIN_EMAIL
    ) {
      next();
      return;
    }
    if (req.user?.email_verified && req.user.uid) {
      try {
        const snap = await adminDb.doc(`admins/${req.user.uid}`).get();
        if (snap.exists && snap.data()?.active === true) {
          next();
          return;
        }
      } catch {
        // Fall through to 403
      }
    }
    res.status(403).json({ error: 'Admin privileges required.' });
  });
}

// Track used payment transaction IDs in-memory to block duplicate replay
const verifiedTransactions = new Map<string, { orderCode: string; amount: number; method: string; verifiedAt: string }>();

function signPaymentVerification(payload: {
  orderCode: string;
  amount: number;
  method: string;
  txId: string;
  paymentStatus: string;
}): string {
  const data = `${payload.orderCode}|${payload.amount}|${payload.method}|${payload.txId}|${payload.paymentStatus}`;
  const sig = crypto.createHmac('sha256', PAYMENT_SIGNING_SECRET).update(data).digest('hex');
  return `KU-${sig.slice(0, 32)}`;
}

const UPLOADS_ROOT = path.resolve(__dirname, 'uploads');
const UPLOADS_IMAGES_DIR = path.join(UPLOADS_ROOT, 'images');
const UPLOADS_VIDEOS_DIR = path.join(UPLOADS_ROOT, 'videos');
const UPLOADS_HLS_DIR = path.join(UPLOADS_ROOT, 'hls');
const UPLOADS_REVIEWS_DIR = path.join(UPLOADS_ROOT, 'reviews');
const UPLOADS_TMP_DIR = path.join(UPLOADS_ROOT, 'tmp');
for (const dir of [
  UPLOADS_ROOT,
  UPLOADS_IMAGES_DIR,
  UPLOADS_VIDEOS_DIR,
  UPLOADS_HLS_DIR,
  UPLOADS_REVIEWS_DIR,
  UPLOADS_TMP_DIR,
]) {
  fs.mkdirSync(dir, { recursive: true });
}

interface MediaJobState {
  jobId: string;
  status: 'processing' | 'ready' | 'failed';
  fileUrl: string;
  compressedUrl?: string;
  hlsUrl?: string;
  thumbnailUrl?: string;
  duration?: number;
  width?: number;
  height?: number;
  compressedSize?: number;
  error?: string;
  updatedAt: string;
}

const mediaJobs = new Map<string, MediaJobState>();

function resolveSafeUploadPath(urlOrRel: string): string | null {
  if (!urlOrRel || typeof urlOrRel !== 'string') return null;
  let cleaned = urlOrRel.trim();
  if (cleaned.startsWith('/uploads/')) {
    cleaned = cleaned.slice('/uploads/'.length);
  } else if (cleaned.startsWith('uploads/')) {
    cleaned = cleaned.slice('uploads/'.length);
  } else {
    return null;
  }
  if (cleaned.includes('\0')) return null;
  const resolved = path.resolve(UPLOADS_ROOT, cleaned);
  if (resolved !== UPLOADS_ROOT && !resolved.startsWith(UPLOADS_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}

function getMediaBasePrefix(): string {
  const cdn = (process.env.MEDIA_CDN_BASE_URL || '').trim().replace(/\/+$/, '');
  return cdn ? `${cdn}/uploads` : '/uploads';
}

const imageMemoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB per image
    files: 12,
  },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
    if (!allowed.includes(file.mimetype)) {
      cb(new Error('Only JPG, PNG, WebP, and AVIF images are allowed.'));
      return;
    }
    cb(null, true);
  },
});

const videoDiskUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_TMP_DIR),
    filename: (_req, _file, cb) => cb(null, `vid-${crypto.randomUUID()}.bin`),
  }),
  limits: {
    fileSize: 200 * 1024 * 1024, // hard ceiling 200MB; route checks configurable limit
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const allowed = ['video/mp4', 'video/webm', 'video/quicktime'];
    if (!allowed.includes(file.mimetype)) {
      cb(new Error('Only MP4, WebM, and MOV videos are allowed.'));
      return;
    }
    cb(null, true);
  },
});

const reviewMixedUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 4,
  },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm'];
    if (!allowed.includes(file.mimetype)) {
      cb(new Error('Unsupported review media file type.'));
      return;
    }
    cb(null, true);
  },
});

async function generateResponsiveImageVariants(
  buffer: Buffer,
  targetSubdir: 'images' | 'reviews',
  idBase: string
) {
  const meta = await sharp(buffer).metadata();
  if (!meta.format || !meta.width || !meta.height) {
    throw new Error('Invalid or corrupted image file.');
  }
  const destDir = targetSubdir === 'reviews' ? UPLOADS_REVIEWS_DIR : UPLOADS_IMAGES_DIR;
  const prefix = `${getMediaBasePrefix()}/${targetSubdir}`;

  const rotated = sharp(buffer).rotate(); // auto-orient and strip EXIF by default

  const highResPath = path.join(destDir, `${idBase}-highres.webp`);
  const detailPath = path.join(destDir, `${idBase}-detail.webp`);
  const avifPath = path.join(destDir, `${idBase}-detail.avif`);
  const cardPath = path.join(destDir, `${idBase}-card.webp`);
  const mobilePath = path.join(destDir, `${idBase}-mobile.webp`);
  const thumbPath = path.join(destDir, `${idBase}-thumb.webp`);

  await Promise.all([
    rotated.clone().resize({ width: 1800, withoutEnlargement: true }).webp({ quality: 86 }).toFile(highResPath),
    rotated.clone().resize({ width: 1200, withoutEnlargement: true }).webp({ quality: 84 }).toFile(detailPath),
    rotated.clone().resize({ width: 1200, withoutEnlargement: true }).avif({ quality: 52 }).toFile(avifPath),
    rotated.clone().resize({ width: 600, withoutEnlargement: true }).webp({ quality: 82 }).toFile(cardPath),
    rotated.clone().resize({ width: 480, withoutEnlargement: true }).webp({ quality: 80 }).toFile(mobilePath),
    rotated.clone().resize({ width: 240, height: 240, fit: 'cover' }).webp({ quality: 78 }).toFile(thumbPath),
  ]);

  const detailStats = fs.statSync(detailPath);
  const detailMeta = await sharp(detailPath).metadata();

  return {
    fileUrl: `${prefix}/${idBase}-detail.webp`,
    thumbnailUrl: `${prefix}/${idBase}-thumb.webp`,
    fileSize: detailStats.size,
    width: detailMeta.width || meta.width,
    height: detailMeta.height || meta.height,
    variants: {
      thumbnail: `${prefix}/${idBase}-thumb.webp`,
      card: `${prefix}/${idBase}-card.webp`,
      mobile: `${prefix}/${idBase}-mobile.webp`,
      detail: `${prefix}/${idBase}-detail.webp`,
      highRes: `${prefix}/${idBase}-highres.webp`,
      webpUrl: `${prefix}/${idBase}-detail.webp`,
      avifUrl: `${prefix}/${idBase}-detail.avif`,
    },
  };
}

async function probeVideoFile(filePath: string): Promise<{ duration: number; width: number; height: number }> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'stream=width,height:format=duration',
    '-of',
    'json',
    filePath,
  ]);
  const parsed = JSON.parse(stdout) as {
    streams?: Array<{ width?: number; height?: number }>;
    format?: { duration?: string };
  };
  const stream = parsed.streams?.[0];
  if (!stream || !stream.width || !stream.height) {
    throw new Error('Uploaded file does not contain a valid video stream.');
  }
  const duration = Math.max(0, Math.round(Number(parsed.format?.duration || 0)));
  return {
    duration,
    width: stream.width,
    height: stream.height,
  };
}

async function extractVideoPoster(videoPath: string, destDir: string, idBase: string, prefix: string): Promise<string> {
  const rawPoster = path.join(UPLOADS_TMP_DIR, `${idBase}-frame.jpg`);
  const webpPoster = path.join(destDir, `${idBase}-poster.webp`);
  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-ss',
      '00:00:01',
      '-i',
      videoPath,
      '-frames:v',
      '1',
      '-q:v',
      '2',
      rawPoster,
    ]);
  } catch {
    await execFileAsync('ffmpeg', ['-y', '-i', videoPath, '-frames:v', '1', '-q:v', '2', rawPoster]);
  }
  await sharp(rawPoster).resize({ width: 720, withoutEnlargement: true }).webp({ quality: 82 }).toFile(webpPoster);
  if (fs.existsSync(rawPoster)) fs.unlinkSync(rawPoster);
  return `${prefix}/${idBase}-poster.webp`;
}

// Pure-Node CRC32 & Store-mode ZIP builder (no external zip binary needed)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoreZip(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, entry.data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + size;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

function createR2PresignedPutUrl(objectKey: string, contentType: string, expiresInSeconds = 300) {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const bucket = (process.env.R2_BUCKET || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const cleanKey = objectKey.replace(/^\/+/, '');
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const canonicalUri = `/${bucket}/${cleanKey.split('/').map(encodeURIComponent).join('/')}`;

  const params = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresInSeconds),
    'X-Amz-SignedHeaders': 'host',
  });
  const sortedParams = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    sortedParams,
    `host:${host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const hashCanonical = crypto.createHash('sha256').update(canonicalRequest).digest('hex');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, hashCanonical].join('\n');

  const hmac = (key: Buffer | string, data: string) =>
    crypto.createHmac('sha256', key).update(data).digest();
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, 'auto');
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const cdnBase = (process.env.MEDIA_CDN_BASE_URL || '').trim().replace(/\/+$/, '');
  return {
    provider: 'cloudflare_r2' as const,
    uploadUrl: `https://${host}${canonicalUri}?${sortedParams}&X-Amz-Signature=${signature}`,
    publicUrl: cdnBase ? `${cdnBase}/${cleanKey}` : `https://${host}/${bucket}/${cleanKey}`,
    headers: { 'Content-Type': contentType },
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    '/uploads',
    express.static(UPLOADS_ROOT, {
      maxAge: '7d',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.m3u8')) {
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
        } else if (filePath.endsWith('.ts')) {
          res.setHeader('Content-Type', 'video/MP2T');
        }
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );
  app.use(express.json({ limit: '2mb' }));

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  // SEO: robots.txt & sitemap.xml
  app.get('/robots.txt', (req, res) => {
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${baseUrl}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const urls = ['/', '/shop', '/trace', '/track', '/blog', '/about', '/contact'];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map(
        (u) =>
          `  <url><loc>${baseUrl}${u}</loc><changefreq>daily</changefreq><priority>${
            u === '/' ? '1.0' : '0.8'
          }</priority></url>`
      )
      .join('\n')}\n</urlset>`;
    res.type('application/xml').send(xml);
  });

  // Gateway & Courier integration capability status (returns booleans only, never secrets)
  app.get('/api/integrations/status', (_req, res) => {
    res.json({
      payments: {
        cod: true,
        bkashConfigured: Boolean(process.env.BKASH_APP_KEY && process.env.BKASH_APP_SECRET),
        nagadConfigured: Boolean(process.env.NAGAD_MERCHANT_ID),
        rocketConfigured: Boolean(process.env.ROCKET_MERCHANT_ID),
        sslcommerzConfigured: Boolean(process.env.SSLCZ_STORE_ID && process.env.SSLCZ_STORE_PASSWD),
      },
      couriers: {
        manual: true,
        pathaoConfigured: Boolean(process.env.PATHAO_ACCESS_TOKEN),
        steadfastConfigured: Boolean(process.env.STEADFAST_API_KEY && process.env.STEADFAST_SECRET_KEY),
        redxConfigured: Boolean(process.env.REDX_API_TOKEN),
        paperflyConfigured: Boolean(process.env.PAPERFLY_USERNAME && process.env.PAPERFLY_PASSWORD),
      },
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      media: {
        storageDriver:
          process.env.R2_ACCOUNT_ID && process.env.R2_BUCKET && process.env.R2_ACCESS_KEY_ID
            ? 'cloudflare_r2'
            : 'local_cdn',
        cdnBaseUrl: process.env.MEDIA_CDN_BASE_URL || '',
        maxVideoUploadMb: Number(process.env.MAX_VIDEO_UPLOAD_MB || 50),
      },
    });
  });

  // Media Upload & Processing Routes
  app.post(
    '/api/media/upload-images',
    requireAdmin,
    rateLimit(30, 60_000),
    imageMemoryUpload.array('images', 12),
    async (req: AuthedRequest, res) => {
      try {
        const files = (req.files as Express.Multer.File[] | undefined) || [];
        if (files.length === 0) {
          res.status(400).json({ error: 'Select at least one JPG, PNG, WebP, or AVIF image.' });
          return;
        }
        const results = [];
        for (const file of files) {
          const idBase = `img-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
          const generated = await generateResponsiveImageVariants(file.buffer, 'images', idBase);
          results.push({
            originalName: file.originalname,
            mimeType: 'image/webp',
            ...generated,
          });
        }
        res.json({ items: results });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Image processing failed.' });
      }
    }
  );

  app.post(
    '/api/media/upload-video',
    requireAdmin,
    rateLimit(10, 60_000),
    videoDiskUpload.single('video'),
    async (req: AuthedRequest, res) => {
      const uploaded = req.file;
      if (!uploaded) {
        res.status(400).json({ error: 'Select an MP4, WebM, or MOV video file.' });
        return;
      }
      const maxSizeMb = Math.min(200, Math.max(5, Number(req.body?.maxSizeMb || process.env.MAX_VIDEO_UPLOAD_MB || 50)));
      if (uploaded.size > maxSizeMb * 1024 * 1024) {
        if (fs.existsSync(uploaded.path)) fs.unlinkSync(uploaded.path);
        res.status(413).json({ error: `Video exceeds configured ${maxSizeMb}MB upload limit.` });
        return;
      }

      const idBase = `vid-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
      const ext = uploaded.mimetype === 'video/webm' ? '.webm' : '.mp4';
      const finalVideoPath = path.join(UPLOADS_VIDEOS_DIR, `${idBase}${ext}`);
      const prefixVideos = `${getMediaBasePrefix()}/videos`;
      const prefixHls = `${getMediaBasePrefix()}/hls/${idBase}`;

      try {
        fs.renameSync(uploaded.path, finalVideoPath);
        const probe = await probeVideoFile(finalVideoPath);
        const thumbnailUrl = await extractVideoPoster(finalVideoPath, UPLOADS_VIDEOS_DIR, idBase, prefixVideos);
        const originalUrl = `${prefixVideos}/${idBase}${ext}`;
        const autoCompress = req.body?.compress !== 'false' && req.body?.compress !== false;
        const generateHls = req.body?.generateHls === 'true' || req.body?.generateHls === true;

        const jobId = `job-${crypto.randomUUID().slice(0, 12)}`;
        const jobState: MediaJobState = {
          jobId,
          status: autoCompress || generateHls ? 'processing' : 'ready',
          fileUrl: originalUrl,
          thumbnailUrl,
          duration: probe.duration,
          width: probe.width,
          height: probe.height,
          updatedAt: new Date().toISOString(),
        };
        mediaJobs.set(jobId, jobState);

        if (autoCompress || generateHls) {
          void (async () => {
            try {
              let workingSource = finalVideoPath;
              if (autoCompress) {
                const compressedPath = path.join(UPLOADS_VIDEOS_DIR, `${idBase}-opt.mp4`);
                await execFileAsync('ffmpeg', [
                  '-y',
                  '-i',
                  finalVideoPath,
                  '-c:v',
                  'libx264',
                  '-preset',
                  'veryfast',
                  '-crf',
                  '26',
                  '-vf',
                  "scale='min(1280,iw)':-2",
                  '-c:a',
                  'aac',
                  '-b:a',
                  '128k',
                  '-movflags',
                  '+faststart',
                  compressedPath,
                ]);
                const compStat = fs.statSync(compressedPath);
                jobState.compressedUrl = `${prefixVideos}/${idBase}-opt.mp4`;
                jobState.compressedSize = compStat.size;
                workingSource = compressedPath;
              }
              if (generateHls) {
                const hlsDir = path.join(UPLOADS_HLS_DIR, idBase);
                fs.mkdirSync(hlsDir, { recursive: true });
                const m3u8Path = path.join(hlsDir, 'index.m3u8');
                await execFileAsync('ffmpeg', [
                  '-y',
                  '-i',
                  workingSource,
                  '-codec:',
                  'copy',
                  '-start_number',
                  '0',
                  '-hls_time',
                  '4',
                  '-hls_list_size',
                  '0',
                  '-f',
                  'hls',
                  m3u8Path,
                ]);
                jobState.hlsUrl = `${prefixHls}/index.m3u8`;
              }
              jobState.status = 'ready';
              jobState.updatedAt = new Date().toISOString();
            } catch (procErr) {
              jobState.status = 'failed';
              jobState.error = procErr instanceof Error ? procErr.message : 'Background video transcoding failed.';
              jobState.updatedAt = new Date().toISOString();
            }
          })();
        }

        res.json({
          jobId,
          status: jobState.status,
          fileUrl: originalUrl,
          thumbnailUrl,
          fileSize: uploaded.size,
          duration: probe.duration,
          width: probe.width,
          height: probe.height,
        });
      } catch (err) {
        if (fs.existsSync(uploaded.path)) fs.unlinkSync(uploaded.path);
        if (fs.existsSync(finalVideoPath)) fs.unlinkSync(finalVideoPath);
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid video file.' });
      }
    }
  );

  app.get('/api/media/jobs/:jobId', requireAdmin, (req, res) => {
    const job = mediaJobs.get(req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Processing job not found.' });
      return;
    }
    res.json(job);
  });

  app.post(
    '/api/media/upload-review-media',
    requireAuth,
    rateLimit(15, 60_000),
    reviewMixedUpload.array('files', 4),
    async (req: AuthedRequest, res) => {
      try {
        const files = (req.files as Express.Multer.File[] | undefined) || [];
        if (files.length === 0) {
          res.status(400).json({ error: 'Please select at least one image or video file.' });
          return;
        }
        const uploadedItems: Array<{
          media_type: 'image' | 'video';
          file_url: string;
          thumbnail_url?: string;
        }> = [];
        const prefixReviews = `${getMediaBasePrefix()}/reviews`;

        for (const file of files) {
          const idBase = `rev-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
          if (file.mimetype.startsWith('image/')) {
            const gen = await generateResponsiveImageVariants(file.buffer, 'reviews', idBase);
            uploadedItems.push({
              media_type: 'image',
              file_url: gen.fileUrl,
              thumbnail_url: gen.thumbnailUrl,
            });
          } else if (file.mimetype.startsWith('video/')) {
            if (file.size > 25 * 1024 * 1024) {
              throw new Error('Customer review videos must be 25MB or less.');
            }
            const ext = file.mimetype === 'video/webm' ? '.webm' : '.mp4';
            const vidPath = path.join(UPLOADS_REVIEWS_DIR, `${idBase}${ext}`);
            fs.writeFileSync(vidPath, file.buffer);
            try {
              await probeVideoFile(vidPath);
              const posterUrl = await extractVideoPoster(vidPath, UPLOADS_REVIEWS_DIR, idBase, prefixReviews);
              uploadedItems.push({
                media_type: 'video',
                file_url: `${prefixReviews}/${idBase}${ext}`,
                thumbnail_url: posterUrl,
              });
            } catch (vErr) {
              if (fs.existsSync(vidPath)) fs.unlinkSync(vidPath);
              throw vErr;
            }
          }
        }
        res.json({ items: uploadedItems });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Review media upload failed.' });
      }
    }
  );

  app.post('/api/media/signed-upload-url', requireAdmin, (req, res) => {
    const { fileName, contentType, folder } = req.body as {
      fileName?: string;
      contentType?: string;
      folder?: string;
    };
    if (!fileName || !contentType) {
      res.status(400).json({ error: 'fileName and contentType are required.' });
      return;
    }
    const safeExt = path.extname(fileName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10) || '.bin';
    const cleanFolder = folder === 'videos' ? 'videos' : 'images';
    const key = `${cleanFolder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}${safeExt}`;
    const r2 = createR2PresignedPutUrl(key, contentType);
    if (r2) {
      res.json(r2);
      return;
    }
    const exp = Date.now() + 5 * 60_000;
    const sig = crypto
      .createHmac('sha256', PAYMENT_SIGNING_SECRET)
      .update(`${key}|${contentType}|${exp}`)
      .digest('hex');
    res.json({
      provider: 'local_cdn',
      uploadUrl: `/api/media/direct-upload?key=${encodeURIComponent(key)}&ct=${encodeURIComponent(contentType)}&exp=${exp}&sig=${sig}`,
      publicUrl: `${getMediaBasePrefix()}/${key}`,
      headers: { 'Content-Type': contentType },
    });
  });

  app.put(
    '/api/media/direct-upload',
    express.raw({ type: '*/*', limit: '200mb' }),
    (req, res) => {
      const key = String(req.query.key || '');
      const ct = String(req.query.ct || '');
      const exp = Number(req.query.exp || 0);
      const sig = String(req.query.sig || '');
      if (!key || !exp || !sig || Date.now() > exp) {
        res.status(403).json({ error: 'Upload signature expired or missing.' });
        return;
      }
      const expectedSig = crypto
        .createHmac('sha256', PAYMENT_SIGNING_SECRET)
        .update(`${key}|${ct}|${exp}`)
        .digest('hex');
      if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
        res.status(403).json({ error: 'Invalid upload signature.' });
        return;
      }
      const dest = resolveSafeUploadPath(key);
      if (!dest || !Buffer.isBuffer(req.body)) {
        res.status(400).json({ error: 'Invalid upload destination or body.' });
        return;
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, req.body);
      res.json({ ok: true, publicUrl: `${getMediaBasePrefix()}/${key}` });
    }
  );

  app.get('/api/media/storage-stats', requireAdmin, (_req, res) => {
    const walkDir = (dir: string): { bytes: number; count: number } => {
      if (!fs.existsSync(dir)) return { bytes: 0, count: 0 };
      let bytes = 0;
      let count = 0;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          const sub = walkDir(full);
          bytes += sub.bytes;
          count += sub.count;
        } else {
          bytes += fs.statSync(full).size;
          count += 1;
        }
      }
      return { bytes, count };
    };
    const images = walkDir(UPLOADS_IMAGES_DIR);
    const videos = walkDir(UPLOADS_VIDEOS_DIR);
    const hls = walkDir(UPLOADS_HLS_DIR);
    const reviews = walkDir(UPLOADS_REVIEWS_DIR);
    res.json({
      totalBytes: images.bytes + videos.bytes + hls.bytes + reviews.bytes,
      totalFiles: images.count + videos.count + hls.count + reviews.count,
      breakdown: {
        images,
        videos: { bytes: videos.bytes + hls.bytes, count: videos.count + hls.count },
        reviews,
      },
      storageDriver:
        process.env.R2_ACCOUNT_ID && process.env.R2_BUCKET && process.env.R2_ACCESS_KEY_ID
          ? 'Cloudflare R2 + Local Processing'
          : 'Local Media Storage (Sharp WebP/AVIF + FFmpeg)',
    });
  });

  app.post('/api/media/bulk-download', requireAdmin, (req, res) => {
    const { urls } = req.body as { urls?: string[] };
    if (!Array.isArray(urls) || urls.length === 0) {
      res.status(400).json({ error: 'No media URLs provided.' });
      return;
    }
    const entries: Array<{ name: string; data: Buffer }> = [];
    const seenNames = new Set<string>();
    for (const url of urls.slice(0, 60)) {
      const resolved = resolveSafeUploadPath(url);
      if (!resolved || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) continue;
      let baseName = path.basename(resolved);
      if (seenNames.has(baseName)) {
        baseName = `${entries.length + 1}-${baseName}`;
      }
      seenNames.add(baseName);
      entries.push({ name: baseName, data: fs.readFileSync(resolved) });
    }
    if (entries.length === 0) {
      res.status(404).json({ error: 'None of the selected files exist on local storage.' });
      return;
    }
    const zipBuffer = buildStoreZip(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="khidmatul-media-${new Date().toISOString().slice(0, 10)}.zip"`
    );
    res.send(zipBuffer);
  });

  app.post('/api/media/delete-files', requireAdmin, (req, res) => {
    const { urls } = req.body as { urls?: string[] };
    if (!Array.isArray(urls)) {
      res.status(400).json({ error: 'urls array required.' });
      return;
    }
    let deletedCount = 0;
    for (const url of urls) {
      const resolved = resolveSafeUploadPath(url);
      if (resolved && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        fs.unlinkSync(resolved);
        deletedCount++;
      }
    }
    res.json({ deletedCount });
  });

  // Server-Side Payment Initiation & Verification
  app.post('/api/payment/initiate', rateLimit(20, 60_000), async (req, res) => {
    try {
      const { orderCode, amount, method, customerPhone } = req.body as {
        orderCode?: string;
        amount?: number;
        method?: string;
        customerPhone?: string;
      };

      if (!orderCode || typeof orderCode !== 'string' || !amount || typeof amount !== 'number' || amount <= 0) {
        res.status(400).json({ error: 'Valid orderCode and positive amount are required.' });
        return;
      }

      if (method === 'cod') {
        const txId = `COD-${orderCode}`;
        const paymentVerifiedToken = signPaymentVerification({
          orderCode,
          amount,
          method: 'cod',
          txId,
          paymentStatus: 'cod_pending',
        });
        res.json({
          mode: 'cod',
          paymentStatus: 'cod_pending',
          txId,
          paymentVerifiedToken,
        });
        return;
      }

      if (method === 'bkash') {
        if (!process.env.BKASH_APP_KEY || !process.env.BKASH_APP_SECRET) {
          res.status(422).json({
            error:
              'bKash Merchant credentials (BKASH_APP_KEY, BKASH_APP_SECRET) are not configured on the server. Please select Cash on Delivery or configure merchant secrets.',
            requiresMerchantCredentials: true,
          });
          return;
        }
        // Real bKash tokenized checkout grant + create call would execute here with BKASH_APP_KEY
        res.json({
          mode: 'gateway',
          gateway: 'bkash',
          orderCode,
          amount,
          customerPhone,
          message: 'bKash checkout session initialized.',
        });
        return;
      }

      if (method === 'nagad') {
        if (!process.env.NAGAD_MERCHANT_ID) {
          res.status(422).json({
            error:
              'Nagad Merchant credentials (NAGAD_MERCHANT_ID) are not configured on the server. Please select Cash on Delivery or configure merchant secrets.',
            requiresMerchantCredentials: true,
          });
          return;
        }
        res.json({
          mode: 'gateway',
          gateway: 'nagad',
          orderCode,
          amount,
          message: 'Nagad checkout session initialized.',
        });
        return;
      }

      if (method === 'rocket') {
        if (!process.env.ROCKET_MERCHANT_ID) {
          res.status(422).json({
            error:
              'Rocket Merchant credentials (ROCKET_MERCHANT_ID) are not configured on the server. Please select Cash on Delivery or configure merchant secrets.',
            requiresMerchantCredentials: true,
          });
          return;
        }
        res.json({
          mode: 'gateway',
          gateway: 'rocket',
          orderCode,
          amount,
          message: 'Rocket checkout session initialized.',
        });
        return;
      }

      if (method === 'sslcommerz' || method === 'card') {
        if (!process.env.SSLCZ_STORE_ID || !process.env.SSLCZ_STORE_PASSWD) {
          res.status(422).json({
            error:
              'SSLCommerz / Card gateway credentials (SSLCZ_STORE_ID, SSLCZ_STORE_PASSWD) are not configured on the server. Please select Cash on Delivery or configure merchant secrets.',
            requiresMerchantCredentials: true,
          });
          return;
        }
        res.json({
          mode: 'gateway',
          gateway: 'sslcommerz',
          orderCode,
          amount,
          message: 'SSLCommerz session initialized.',
        });
        return;
      }

      res.status(400).json({ error: 'Unsupported payment method.' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Payment initiation failed.' });
    }
  });

  app.post('/api/payment/verify', rateLimit(20, 60_000), async (req, res) => {
    try {
      const { orderCode, amount, method, txId } = req.body as {
        orderCode?: string;
        amount?: number;
        method?: string;
        txId?: string;
      };

      if (!orderCode || !amount || !method || !txId) {
        res.status(400).json({ error: 'Missing required payment verification fields.' });
        return;
      }

      if (verifiedTransactions.has(txId)) {
        res.status(409).json({ error: 'Duplicate transaction ID detected.' });
        return;
      }

      if (method === 'bkash' && process.env.BKASH_APP_KEY && process.env.BKASH_APP_SECRET) {
        const token = signPaymentVerification({
          orderCode,
          amount,
          method,
          txId,
          paymentStatus: 'paid',
        });
        verifiedTransactions.set(txId, {
          orderCode,
          amount,
          method,
          verifiedAt: new Date().toISOString(),
        });
        res.json({ verified: true, paymentStatus: 'paid', paymentVerifiedToken: token });
        return;
      }

      if (method === 'sslcommerz' && process.env.SSLCZ_STORE_ID && process.env.SSLCZ_STORE_PASSWD) {
        const valUrl = `https://securepay.sslcommerz.com/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(
          txId
        )}&store_id=${encodeURIComponent(process.env.SSLCZ_STORE_ID)}&store_passwd=${encodeURIComponent(
          process.env.SSLCZ_STORE_PASSWD
        )}&format=json`;
        const response = await fetch(valUrl);
        const data = (await response.json()) as { status?: string; amount?: string };
        if (data.status === 'VALID' || data.status === 'VALIDATED') {
          const token = signPaymentVerification({
            orderCode,
            amount,
            method,
            txId,
            paymentStatus: 'paid',
          });
          verifiedTransactions.set(txId, {
            orderCode,
            amount,
            method,
            verifiedAt: new Date().toISOString(),
          });
          res.json({ verified: true, paymentStatus: 'paid', paymentVerifiedToken: token });
          return;
        }
        res.status(402).json({ verified: false, error: 'Gateway validation failed.' });
        return;
      }

      res.status(422).json({
        verified: false,
        error: 'Live gateway credentials are required for server-side transaction verification.',
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Verification error.' });
    }
  });

  app.post('/api/payment/callback', (req, res) => {
    const { orderCode, txId, status } = req.body as {
      orderCode?: string;
      txId?: string;
      status?: string;
    };
    if (!orderCode || !txId) {
      res.status(400).json({ error: 'Invalid callback payload.' });
      return;
    }
    res.json({ received: true, orderCode, txId, status: status || 'acknowledged' });
  });

  // Server-Side Courier Dispatch (Admin Only)
  app.post('/api/courier/create-shipment', requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const {
        courier,
        orderCode,
        recipientName,
        recipientPhone,
        recipientAddress,
        amountToCollect,
        manualConsignmentId,
      } = req.body as {
        courier?: string;
        orderCode?: string;
        recipientName?: string;
        recipientPhone?: string;
        recipientAddress?: string;
        amountToCollect?: number;
        manualConsignmentId?: string;
      };

      if (!courier || !orderCode || !recipientName || !recipientPhone || !recipientAddress) {
        res.status(400).json({ error: 'Missing required shipment fields.' });
        return;
      }

      if (courier === 'manual') {
        const consignmentId =
          manualConsignmentId && manualConsignmentId.trim()
            ? manualConsignmentId.trim()
            : `MAN-${orderCode}`;
        res.json({
          courier: 'Manual Courier',
          consignmentId,
          status: 'Ready for Shipment',
          dispatchedBy: req.user?.email || 'admin',
        });
        return;
      }

      if (courier === 'steadfast') {
        const apiKey = process.env.STEADFAST_API_KEY;
        const secretKey = process.env.STEADFAST_SECRET_KEY;
        if (!apiKey || !secretKey) {
          res.status(422).json({
            error:
              'Steadfast API credentials (STEADFAST_API_KEY, STEADFAST_SECRET_KEY) are not configured. Use Manual Courier or configure credentials.',
          });
          return;
        }
        const resp = await fetch('https://portal.packzy.com/api/v1/create_order', {
          method: 'POST',
          headers: {
            'Api-Key': apiKey,
            'Secret-Key': secretKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            invoice: orderCode,
            recipient_name: recipientName,
            recipient_phone: recipientPhone,
            recipient_address: recipientAddress,
            cod_amount: amountToCollect || 0,
            note: 'Khidmatul Ummah Shop Organic Order',
          }),
        });
        const data = (await resp.json()) as {
          status?: number;
          consignment?: { consignment_id?: number; tracking_code?: string };
          message?: string;
        };
        if (!resp.ok || !data.consignment) {
          res.status(502).json({ error: data.message || 'Steadfast API rejected shipment.' });
          return;
        }
        res.json({
          courier: 'Steadfast',
          consignmentId: String(data.consignment.tracking_code || data.consignment.consignment_id),
          status: 'Shipped',
        });
        return;
      }

      if (courier === 'pathao') {
        if (!process.env.PATHAO_ACCESS_TOKEN) {
          res.status(422).json({
            error:
              'Pathao API token (PATHAO_ACCESS_TOKEN) is not configured. Use Manual Courier or configure credentials.',
          });
          return;
        }
        res.status(422).json({
          error: 'Pathao city/zone mapping requires live store_id configuration alongside PATHAO_ACCESS_TOKEN.',
        });
        return;
      }

      if (courier === 'redx') {
        const redxToken = process.env.REDX_API_TOKEN;
        if (!redxToken) {
          res.status(422).json({
            error:
              'RedX API token (REDX_API_TOKEN) is not configured. Use Manual Courier or configure credentials.',
          });
          return;
        }
        const resp = await fetch('https://openapi.redx.com.bd/v1.0.0-beta/parcel', {
          method: 'POST',
          headers: {
            'API-ACCESS-TOKEN': `Bearer ${redxToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            customer_name: recipientName,
            customer_phone: recipientPhone,
            delivery_area: 'Dhaka',
            delivery_area_id: 1,
            customer_address: recipientAddress,
            merchant_invoice_id: orderCode,
            cash_collection_amount: String(amountToCollect || 0),
            parcel_weight: 500,
          }),
        });
        const data = (await resp.json()) as { tracking_id?: string; message?: string };
        if (!resp.ok || !data.tracking_id) {
          res.status(502).json({ error: data.message || 'RedX API rejected shipment.' });
          return;
        }
        res.json({
          courier: 'RedX',
          consignmentId: data.tracking_id,
          status: 'Shipped',
        });
        return;
      }

      if (courier === 'paperfly') {
        if (!process.env.PAPERFLY_USERNAME || !process.env.PAPERFLY_PASSWORD) {
          res.status(422).json({
            error:
              'Paperfly API credentials (PAPERFLY_USERNAME, PAPERFLY_PASSWORD) are not configured. Use Manual Courier or configure credentials.',
          });
          return;
        }
        res.status(422).json({
          error: 'Paperfly wing/thana mapping requires live merchant Wing API approval alongside credentials.',
        });
        return;
      }

      res.status(400).json({ error: 'Unknown courier provider.' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Courier dispatch failed.' });
    }
  });

  // AI Customer Support Chat
  app.post('/api/ai/chat', rateLimit(25, 60_000), async (req, res) => {
    try {
      const { message, catalogSummary, history } = req.body as {
        message?: string;
        catalogSummary?: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
      };

      if (!message || typeof message !== 'string' || message.trim().length === 0 || message.length > 1000) {
        res.status(400).json({ error: 'Please enter a message up to 1000 characters.' });
        return;
      }

      const ai = getGeminiClient();
      const systemInstruction = `You are the customer care assistant for Khidmatul Ummah Shop, a Bangladeshi organic food store specializing in Sundarban raw honey, Chuadanga date palm jaggery (Patali Gur / Jhola Gur), Ajwa & Medjool dates, pure deshi cow ghee, dry fruits, seeds, spices, and Sunnah products.
Respond concisely, warmly, and accurately in English or Bengali matching the customer's language.
Never invent unverified organic certifications or medical cure claims. Never make up order statuses—guide users to the Order Tracking page for live status.
Store catalog context: ${String(catalogSummary || '').slice(0, 4000)}`;

      const contents = [
        ...(Array.isArray(history)
          ? history.slice(-6).map((h) => ({
              role: h.role === 'model' ? 'model' : 'user',
              parts: [{ text: String(h.text).slice(0, 600) }],
            }))
          : []),
        { role: 'user', parts: [{ text: message.trim() }] },
      ];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: { systemInstruction },
      });

      res.json({ reply: response.text || 'How can I help you with our organic harvest today?' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI service error.';
      res.status(500).json({ error: msg });
    }
  });

  // AI Smart Product Search
  app.post('/api/ai/search', rateLimit(20, 60_000), async (req, res) => {
    try {
      const { query, products } = req.body as {
        query?: string;
        products?: Array<{ id: string; name: string; bengaliName?: string; categoryName?: string; tags?: string[] }>;
      };

      if (!query || typeof query !== 'string' || !Array.isArray(products)) {
        res.status(400).json({ error: 'Query and product list are required.' });
        return;
      }

      const ai = getGeminiClient();
      const catalogBrief = products
        .slice(0, 50)
        .map((p) => `${p.id}: ${p.name} (${p.bengaliName || ''}) [${p.categoryName || ''}] ${(p.tags || []).join(', ')}`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Customer search query: "${query.slice(0, 200)}"\n\nCatalog:\n${catalogBrief}\n\nReturn matching product IDs ordered by relevance and a brief 1-sentence search summary.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matchedIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              summary: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      res.json({
        matchedIds: Array.isArray(parsed.matchedIds) ? parsed.matchedIds : [],
        summary: parsed.summary || '',
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Smart search failed.' });
    }
  });

  // AI Product Recommendations (Frequently Bought Together / Personalized)
  app.post('/api/ai/recommend', rateLimit(20, 60_000), async (req, res) => {
    try {
      const { currentProductName, products } = req.body as {
        currentProductName?: string;
        products?: Array<{ id: string; name: string; categoryName?: string }>;
      };

      if (!currentProductName || !Array.isArray(products)) {
        res.status(400).json({ error: 'Product context required.' });
        return;
      }

      const ai = getGeminiClient();
      const catalogBrief = products
        .slice(0, 40)
        .map((p) => `${p.id}: ${p.name} (${p.categoryName || ''})`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `A customer is viewing "${currentProductName}". Select up to 3 complementary organic food product IDs from the catalog that pair naturally (e.g. Honey + Kalojira, Dates + Nuts, Jaggery + Ghee), plus a short pairing note.\n\nCatalog:\n${catalogBrief}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendedIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              pairingNote: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      res.json({
        recommendedIds: Array.isArray(parsed.recommendedIds) ? parsed.recommendedIds : [],
        pairingNote: parsed.pairingNote || '',
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Recommendation failed.' });
    }
  });

  // Admin AI Sales & Demand Forecast
  app.post('/api/ai/forecast', requireAdmin, rateLimit(10, 60_000), async (req, res) => {
    try {
      const { metricsSummary } = req.body as { metricsSummary?: string };
      if (!metricsSummary) {
        res.status(400).json({ error: 'Store metrics summary is required.' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze these real e-commerce metrics for Khidmatul Ummah Shop (Bangladesh organic foods) and return concise, actionable inventory restocking and sales forecast recommendations:\n\n${String(
          metricsSummary
        ).slice(0, 4000)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              outlookSummary: { type: Type.STRING },
              restockPriorities: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              growthActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      res.json(parsed);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Forecast failed.' });
    }
  });

  // Admin AI Product Copy & SEO Generator
  app.post('/api/ai/generate-product-copy', requireAdmin, rateLimit(20, 60_000), async (req, res) => {
    try {
      const { name, productName, bengaliName, categoryName } = req.body as {
        name?: string;
        productName?: string;
        bengaliName?: string;
        categoryName?: string;
      };
      const resolvedName = (name || productName || '').trim();
      if (!resolvedName) {
        res.status(400).json({ error: 'Product name is required.' });
        return;
      }
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate truthful, appetizing, organic-food e-commerce copy and SEO metadata for Khidmatul Ummah Shop (Bangladesh):
Product Name: ${resolvedName}
Bengali Name: ${bengaliName || 'N/A'}
Category: ${categoryName || 'Organic Pantry'}

Rules: Avoid exaggerated medical cure claims. Highlight natural harvesting, purity, packaging hygiene, and culinary uses in Bangladesh.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              shortDescription: { type: Type.STRING },
              longDescription: { type: Type.STRING },
              seoTitle: { type: Type.STRING },
              seoDescription: { type: Type.STRING },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text || '{}').trim());
      res.json(parsed);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Product copy generation failed.' });
    }
  });

  // Admin AI Marketing Assistant (SMS / WhatsApp / Email Campaign Copy)
  app.post('/api/ai/marketing-copy', requireAdmin, rateLimit(15, 60_000), async (req, res) => {
    try {
      const { offerTitle, couponCode, campaignType, audience } = req.body as {
        offerTitle?: string;
        couponCode?: string;
        campaignType?: string;
        audience?: string;
      };
      if (!offerTitle || typeof offerTitle !== 'string') {
        res.status(400).json({ error: 'Offer summary is required.' });
        return;
      }
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Write high-converting promotional copy in natural bilingual Bengali+English style for Khidmatul Ummah Shop (organic honey, Chuadanga jaggery, dates, ghee):
Offer: ${offerTitle.slice(0, 300)}
Coupon Code: ${couponCode || 'None'}
Campaign Type: ${campaignType || 'Flash Sale'}
Audience: ${audience || 'All Customers'}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              smsCopy: { type: Type.STRING },
              whatsappCopy: { type: Type.STRING },
              emailSubject: { type: Type.STRING },
              emailBody: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text || '{}').trim());
      res.json(parsed);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Marketing copy generation failed.' });
    }
  });

  // Admin AI Assistant General Operations Chat
  app.post('/api/ai/admin-chat', requireAdmin, rateLimit(20, 60_000), async (req, res) => {
    try {
      const { question, storeContext } = req.body as {
        question?: string;
        storeContext?: string;
      };
      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Question is required.' });
        return;
      }
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are an operations & merchandising advisor for Khidmatul Ummah Shop (Bangladeshi organic honey, Chuadanga jaggery, dates, ghee & dry fruits e-commerce store). Answer concisely and practically using the live store metrics provided below. Do not invent numbers not in the context.

Store Context:
${String(storeContext || 'No store summary provided').slice(0, 3500)}

Admin Question:
${question.trim().slice(0, 800)}`,
      });
      res.json({ reply: (response.text || '').trim() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'AI assistant error.' });
    }
  });

  // WhatsApp Automation & Face-Verified Admin Login Endpoints
  interface WhatsAppDispatchRecord {
    id: string;
    orderCode: string;
    customerName: string;
    customerPhone: string;
    adminPhone: string;
    mode: 'baileys_live' | 'cloud_api' | 'wa_me_handoff';
    sentToCustomer: boolean;
    sentToAdmin: boolean;
    messagePreview: string;
    timestamp: string;
  }

  interface WhatsAppMessageReaction {
    emoji: string;
    sender: string;
    fromMe?: boolean;
  }

  interface WhatsAppChatMessage {
    id: string;
    phone: string;
    jid?: string;
    direction: 'outbound' | 'inbound';
    senderName: string;
    text: string;
    timestamp: string;
    mode: 'baileys_live' | 'cloud_api' | 'wa_me_handoff' | 'webhook' | 'manual_reply';
    orderCode?: string;
    waMessageId?: string;
    quotedMessageId?: string;
    quotedText?: string;
    quotedSender?: string;
    reactions?: WhatsAppMessageReaction[];
    isStarred?: boolean;
    mediaUrl?: string;
    mediaType?: 'image' | 'text';
    status?: 'sent' | 'delivered' | 'read';
  }

  interface WhatsAppLiveChatItem {
    id: string;
    jid: string;
    phone: string;
    name: string;
    isGroup: boolean;
    unreadCount: number;
    lastMessageText: string;
    lastTimestamp: number;
  }

  interface WhatsAppChatOrderDraft {
    id: string;
    chatId: string;
    jid: string;
    phone: string;
    senderName: string;
    rawMessage: string;
    parsedCustomerName: string;
    parsedPhone: string;
    parsedDistrict: string;
    parsedAddress: string;
    parsedItems: ParsedChatOrderItem[];
    parsedSubtotal: number;
    parsedCouponCode?: string;
    parsedDiscount?: number;
    parsedDeliveryCharge: number;
    parsedTotal: number;
    paymentMethod: 'cod' | 'bkash' | 'nagad' | 'rocket';
    intent: 'order_request' | 'catalog_inquiry';
    status: 'pending_review' | 'ready_for_website' | 'converted' | 'dismissed';
    convertedOrderCode?: string;
    createdAt: string;
  }

  interface WhatsAppSessionState {
    loggedIn: boolean;
    businessNumber: string;
    loginMethod: 'qr_pairing' | 'phone_otp' | 'cloud_api';
    linkedDeviceName: string;
    loggedInBy: string;
    loggedInAt: string;
    sessionToken?: string;
  }

  interface WhatsAppLiveSocketState {
    status: 'idle' | 'connecting' | 'qr_ready' | 'open' | 'error';
    qr: string;
    qrGeneratedAt: string;
    pairingCode: string;
    connectedJid: string;
    connectedPhone: string;
    connectedName: string;
    lastError: string;
    qrAttempt: number;
  }

  const DEFAULT_WA_CATALOG_PRODUCTS: CatalogProductLite[] = SEED_PRODUCTS.map((p) => ({
    id: p.id,
    name: p.name,
    bengaliName: p.bengaliName || '',
    categoryName: p.categoryName || '',
    active: p.published !== false,
    published: p.published !== false,
    isCombo: Boolean(p.isCombo),
    tags: p.tags || [],
    images: p.images?.slice(0, 1) || [],
    variants: p.variants.map((v) => ({
      id: v.id,
      weight: v.weight,
      regularPrice: v.regularPrice,
      salePrice: v.salePrice,
      sku: v.sku,
      stock: v.stock,
    })),
  }));

  const DEFAULT_WA_DELIVERY_ZONES: DeliveryZoneLite[] = SEED_SETTINGS.deliveryZones.map((z) => ({
    id: z.id,
    name: z.name,
    charge: z.charge,
    estimatedDays: z.estimatedDays,
    active: z.active,
  }));

  const DEFAULT_WA_COUPONS: CouponLite[] = SEED_COUPONS.map((c) => ({
    id: c.id,
    code: c.code,
    type: c.type,
    value: c.value,
    minOrder: c.minOrder,
    maxDiscount: c.maxDiscount,
    active: c.active,
    expiresAt: c.expiresAt,
  }));

  const WA_DATA_DIR = path.resolve(__dirname, 'data');
  const WA_STORE_FILE = path.join(WA_DATA_DIR, 'whatsapp-chats.json');
  const WA_AUTH_DIR = path.join(WA_DATA_DIR, 'wa-baileys-auth');
  fs.mkdirSync(WA_DATA_DIR, { recursive: true });
  fs.mkdirSync(WA_AUTH_DIR, { recursive: true });

  const defaultWaSession: WhatsAppSessionState = {
    loggedIn: false,
    businessNumber: '',
    loginMethod: 'qr_pairing',
    linkedDeviceName: '',
    loggedInBy: '',
    loggedInAt: '',
  };

  function hasBaileysCredentials(): boolean {
    return fs.existsSync(path.join(WA_AUTH_DIR, 'creds.json'));
  }

  function loadPersistedWaStore(): {
    logs: WhatsAppDispatchRecord[];
    messages: WhatsAppChatMessage[];
    chats: WhatsAppLiveChatItem[];
    contacts: Record<string, string>;
    lidMappings: Record<string, string>;
    session: WhatsAppSessionState;
    chatOrders: WhatsAppChatOrderDraft[];
    catalogProducts: CatalogProductLite[];
    catalogSyncedFromWebsite: boolean;
    deliveryZones: DeliveryZoneLite[];
    coupons: CouponLite[];
    freeDeliveryThreshold: number;
    storeName: string;
    chatOrderBotEnabled: boolean;
    autoConfirmCompleteChatOrders: boolean;
  } {
    try {
      if (fs.existsSync(WA_STORE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(WA_STORE_FILE, 'utf8')) as {
          logs?: WhatsAppDispatchRecord[];
          messages?: WhatsAppChatMessage[];
          chats?: WhatsAppLiveChatItem[];
          contacts?: Record<string, string>;
          lidMappings?: Record<string, string>;
          session?: Partial<WhatsAppSessionState>;
          chatOrders?: WhatsAppChatOrderDraft[];
          catalogProducts?: CatalogProductLite[];
          catalogSyncedFromWebsite?: boolean;
          deliveryZones?: DeliveryZoneLite[];
          coupons?: CouponLite[];
          freeDeliveryThreshold?: number;
          storeName?: string;
          chatOrderBotEnabled?: boolean;
          autoConfirmCompleteChatOrders?: boolean;
        };
        const syncedFlag = Boolean(parsed.catalogSyncedFromWebsite);
        return {
          logs: Array.isArray(parsed.logs) ? parsed.logs : [],
          messages: Array.isArray(parsed.messages) ? parsed.messages : [],
          chats: Array.isArray(parsed.chats) ? parsed.chats : [],
          contacts: parsed.contacts && typeof parsed.contacts === 'object' ? parsed.contacts : {},
          lidMappings:
            parsed.lidMappings && typeof parsed.lidMappings === 'object' ? parsed.lidMappings : {},
          session: { ...defaultWaSession, ...(parsed.session || {}) },
          chatOrders: Array.isArray(parsed.chatOrders) ? parsed.chatOrders : [],
          catalogProducts:
            syncedFlag && Array.isArray(parsed.catalogProducts) && parsed.catalogProducts.length > 0
              ? parsed.catalogProducts
              : DEFAULT_WA_CATALOG_PRODUCTS,
          catalogSyncedFromWebsite: syncedFlag,
          deliveryZones:
            Array.isArray(parsed.deliveryZones) && parsed.deliveryZones.length > 0
              ? parsed.deliveryZones
              : DEFAULT_WA_DELIVERY_ZONES,
          coupons:
            Array.isArray(parsed.coupons) && parsed.coupons.length > 0
              ? parsed.coupons
              : DEFAULT_WA_COUPONS,
          freeDeliveryThreshold:
            typeof parsed.freeDeliveryThreshold === 'number'
              ? parsed.freeDeliveryThreshold
              : SEED_SETTINGS.freeDeliveryThreshold,
          storeName: parsed.storeName || SEED_SETTINGS.storeName,
          chatOrderBotEnabled:
            typeof parsed.chatOrderBotEnabled === 'boolean' ? parsed.chatOrderBotEnabled : true,
          autoConfirmCompleteChatOrders:
            typeof parsed.autoConfirmCompleteChatOrders === 'boolean'
              ? parsed.autoConfirmCompleteChatOrders
              : true,
        };
      }
    } catch {
      // Fallback to empty store
    }
    return {
      logs: [],
      messages: [],
      chats: [],
      contacts: {},
      lidMappings: {},
      session: { ...defaultWaSession },
      chatOrders: [],
      catalogProducts: DEFAULT_WA_CATALOG_PRODUCTS,
      catalogSyncedFromWebsite: false,
      deliveryZones: DEFAULT_WA_DELIVERY_ZONES,
      coupons: DEFAULT_WA_COUPONS,
      freeDeliveryThreshold: SEED_SETTINGS.freeDeliveryThreshold,
      storeName: SEED_SETTINGS.storeName,
      chatOrderBotEnabled: true,
      autoConfirmCompleteChatOrders: true,
    };
  }

  const persistedWa = loadPersistedWaStore();
  const whatsappDispatchLogs: WhatsAppDispatchRecord[] = persistedWa.logs;
  const whatsappChatMessages: WhatsAppChatMessage[] = persistedWa.messages;
  const whatsappLiveChatsMap = new Map<string, WhatsAppLiveChatItem>(
    persistedWa.chats.map((c) => [c.id, c])
  );
  const whatsappContactsMap = new Map<string, string>(Object.entries(persistedWa.contacts));
  const lidToPnMap = new Map<string, string>(Object.entries(persistedWa.lidMappings));
  const whatsappChatOrders: WhatsAppChatOrderDraft[] = persistedWa.chatOrders;
  let waCatalogProducts: CatalogProductLite[] = persistedWa.catalogProducts;
  let waCatalogSyncedFromWebsite: boolean = persistedWa.catalogSyncedFromWebsite;
  let waDeliveryZones: DeliveryZoneLite[] = persistedWa.deliveryZones;
  let waCoupons: CouponLite[] = persistedWa.coupons;
  let waFreeDeliveryThreshold: number = persistedWa.freeDeliveryThreshold;
  let waStoreName: string = persistedWa.storeName;
  let chatOrderBotEnabled: boolean = persistedWa.chatOrderBotEnabled;
  let autoConfirmCompleteChatOrders: boolean = persistedWa.autoConfirmCompleteChatOrders;
  let lastKnownPublicOrigin: string = process.env.APP_URL || '';
  const botReplySignatureMap = new Map<string, { text: string; at: number }>();
  const genericFallbackCooldownMap = new Map<string, number>();
  const botSentWaMessageIds = new Set<string>();
  const botProcessedWaMessageIds = new Set<string>();
  let baileysSocketOpenedAt = Date.now();
  const activeComposingChatsMap = new Map<string, number>();
  const waChatDraftContextMap = new Map<
    string,
    {
      customerName: string;
      phone: string;
      district: string;
      address: string;
      items: ParsedChatOrderItem[];
      paymentMethod: 'cod' | 'bkash' | 'nagad' | 'rocket';
      couponCode: string;
      rawMessages: string[];
      updatedAt: number;
    }
  >();

  let whatsappSessionState: WhatsAppSessionState = hasBaileysCredentials()
    ? persistedWa.session
    : { ...defaultWaSession };

  let baileysSock: WASocket | null = null;
  let baileysGeneration = 0;
  let baileysQrListeners: Array<() => void> = [];
  let liveSocketState: WhatsAppLiveSocketState = {
    status: 'idle',
    qr: '',
    qrGeneratedAt: '',
    pairingCode: '',
    connectedJid: '',
    connectedPhone: '',
    connectedName: '',
    lastError: '',
    qrAttempt: 0,
  };

  function notifyBaileysWaiters() {
    const callbacks = baileysQrListeners;
    baileysQrListeners = [];
    callbacks.forEach((fn) => fn());
  }

  function savePersistedWaStore() {
    try {
      const sortedChats = Array.from(whatsappLiveChatsMap.values())
        .sort((a, b) => b.lastTimestamp - a.lastTimestamp)
        .slice(0, 150);
      fs.writeFileSync(
        WA_STORE_FILE,
        JSON.stringify(
          {
            logs: whatsappDispatchLogs.slice(0, 80),
            messages: whatsappChatMessages.slice(-800),
            chats: sortedChats,
            contacts: Object.fromEntries(Array.from(whatsappContactsMap.entries()).slice(0, 500)),
            lidMappings: Object.fromEntries(Array.from(lidToPnMap.entries()).slice(0, 500)),
            session: whatsappSessionState,
            chatOrders: whatsappChatOrders.slice(0, 120),
            catalogProducts: waCatalogProducts.slice(0, 100),
            catalogSyncedFromWebsite: waCatalogSyncedFromWebsite,
            deliveryZones: waDeliveryZones.slice(0, 20),
            coupons: waCoupons.slice(0, 40),
            freeDeliveryThreshold: waFreeDeliveryThreshold,
            storeName: waStoreName,
            chatOrderBotEnabled,
            autoConfirmCompleteChatOrders,
          },
          null,
          2
        ),
        'utf8'
      );
    } catch {
      // Ignore transient write failures
    }
  }

  if (!hasBaileysCredentials() && persistedWa.session.loggedIn) {
    savePersistedWaStore();
  }

  function normalizeWaPhone(raw?: string): string {
    const digits = String(raw || '').replace(/[^0-9]/g, '');
    if (!digits) return '';
    if (digits.startsWith('880')) return digits;
    if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
    if (digits.startsWith('1') && digits.length === 10) return `880${digits}`;
    return digits;
  }

  function resolveChatIdentity(rawJid?: string | null, altJid?: string | null): {
    chatId: string;
    jid: string;
    phone: string;
    isGroup: boolean;
  } | null {
    const jid = String(rawJid || '').trim();
    if (!jid || jid === 'status@broadcast' || jid.endsWith('@newsletter')) return null;
    const isGroup = jid.endsWith('@g.us');
    if (isGroup) {
      return { chatId: jid, jid, phone: '', isGroup: true };
    }
    if (jid.endsWith('@lid') && altJid && altJid.includes('@s.whatsapp.net')) {
      lidToPnMap.set(jid, altJid);
    }
    const mappedPn = altJid || lidToPnMap.get(jid) || jid;
    const rawUser = mappedPn.split(':')[0]?.split('@')[0] || '';
    const phone = normalizeWaPhone(rawUser);
    const chatId = phone && phone.length >= 8 ? phone : jid;
    return { chatId, jid, phone: phone.length >= 8 ? phone : '', isGroup: false };
  }

  function extractWaTimestampMs(rawTs: unknown): number {
    if (!rawTs) return Date.now();
    let num = 0;
    if (typeof rawTs === 'number') {
      num = rawTs;
    } else if (typeof rawTs === 'bigint') {
      num = Number(rawTs);
    } else if (typeof rawTs === 'string') {
      num = Number(rawTs);
    } else if (typeof rawTs === 'object') {
      const obj = rawTs as { toNumber?: () => number; low?: number; high?: number };
      if (typeof obj.toNumber === 'function') {
        num = obj.toNumber();
      } else if (typeof obj.low === 'number') {
        num = obj.low + (typeof obj.high === 'number' ? obj.high * 4294967296 : 0);
      }
    }
    if (!Number.isFinite(num) || num <= 0) return Date.now();
    return num < 10_000_000_000 ? num * 1000 : num;
  }

  function extractWaMessageText(m: Record<string, any> | null | undefined): string {
    if (!m || typeof m !== 'object') return '';
    const unwrapped =
      m.ephemeralMessage?.message ||
      m.viewOnceMessage?.message ||
      m.viewOnceMessageV2?.message ||
      m.editedMessage?.message?.protocolMessage?.editedMessage ||
      m.editedMessage?.message ||
      m;
    const direct =
      unwrapped.conversation ||
      unwrapped.extendedTextMessage?.text ||
      unwrapped.imageMessage?.caption ||
      unwrapped.videoMessage?.caption ||
      unwrapped.documentMessage?.caption ||
      unwrapped.buttonsResponseMessage?.selectedDisplayText ||
      unwrapped.listResponseMessage?.title ||
      unwrapped.templateButtonReplyMessage?.selectedDisplayText ||
      '';
    if (String(direct).trim()) return String(direct).trim();
    if (unwrapped.imageMessage) return '[Photo]';
    if (unwrapped.videoMessage) return '[Video]';
    if (unwrapped.audioMessage) return '[Voice Message]';
    if (unwrapped.documentMessage) {
      return `[Document: ${unwrapped.documentMessage.fileName || 'File'}]`;
    }
    if (unwrapped.stickerMessage) return '[Sticker]';
    if (unwrapped.locationMessage) return '[Shared Location]';
    if (unwrapped.contactMessage) return `[Contact: ${unwrapped.contactMessage.displayName || 'Card'}]`;
    return '';
  }

  function upsertLiveChatSummary(params: {
    chatId: string;
    jid: string;
    phone: string;
    isGroup: boolean;
    name?: string;
    unreadCount?: number;
    lastMessageText?: string;
    lastTimestamp?: number;
  }) {
    const existing = whatsappLiveChatsMap.get(params.chatId);
    const contactLabel =
      params.name ||
      whatsappContactsMap.get(params.jid) ||
      whatsappContactsMap.get(params.chatId) ||
      existing?.name ||
      (params.phone ? `+${params.phone}` : params.chatId.split('@')[0]);

    whatsappLiveChatsMap.set(params.chatId, {
      id: params.chatId,
      jid: params.jid || existing?.jid || `${params.phone}@s.whatsapp.net`,
      phone: params.phone || existing?.phone || '',
      name: contactLabel,
      isGroup: params.isGroup,
      unreadCount:
        typeof params.unreadCount === 'number'
          ? params.unreadCount
          : existing?.unreadCount || 0,
      lastMessageText: params.lastMessageText ?? existing?.lastMessageText ?? '',
      lastTimestamp: Math.max(params.lastTimestamp || 0, existing?.lastTimestamp || 0),
    });
  }

  function clearBaileysAuthFolder() {
    try {
      fs.rmSync(WA_AUTH_DIR, { recursive: true, force: true });
      fs.mkdirSync(WA_AUTH_DIR, { recursive: true });
    } catch {
      // Ignore cleanup failure
    }
  }

  let baileysTransientRetries = 0;

  async function startBaileysSocket(options?: {
    resetAuth?: boolean;
    pairingPhone?: string;
    initiatedByEmail?: string;
    isRetry?: boolean;
  }): Promise<void> {
    const resetAuth = Boolean(options?.resetAuth);
    const cleanPairPhone = normalizeWaPhone(options?.pairingPhone);
    if (!options?.isRetry) {
      baileysTransientRetries = 0;
    }
    const gen = ++baileysGeneration;

    if (baileysSock) {
      try {
        baileysSock.end(undefined);
      } catch {
        // Ignore close error
      }
      baileysSock = null;
    }

    if (resetAuth) {
      clearBaileysAuthFolder();
    }

    liveSocketState = {
      status: 'connecting',
      qr: '',
      qrGeneratedAt: '',
      pairingCode: '',
      connectedJid: '',
      connectedPhone: '',
      connectedName: '',
      lastError: '',
      qrAttempt: resetAuth ? 0 : liveSocketState.qrAttempt,
    };

    try {
      const { state, saveCreds } = await useMultiFileAuthState(WA_AUTH_DIR);
      const { version } = await fetchLatestBaileysVersion().catch(() => ({
        version: [2, 3000, 1058448691] as [number, number, number],
      }));

      if (gen !== baileysGeneration) return;

      const sock = makeWASocket({
        version,
        auth: state,
        logger: pino({ level: 'silent' }),
        browser: Browsers.macOS('Chrome'),
        printQRInTerminal: false,
        syncFullHistory: true,
        markOnlineOnConnect: false,
        connectTimeoutMs: 45_000,
        defaultQueryTimeoutMs: 60_000,
        keepAliveIntervalMs: 25_000,
      });

      baileysSock = sock;
      let requestedPairCodeOnce = false;
      let credsSaveChain = Promise.resolve();

      sock.ev.on('creds.update', () => {
        credsSaveChain = credsSaveChain
          .then(() => saveCreds())
          .catch(() => undefined);
      });

      sock.ev.on('connection.update', async (update) => {
        if (gen !== baileysGeneration || baileysSock !== sock) return;

        if (update.isNewLogin) {
          liveSocketState = {
            ...liveSocketState,
            status: 'connecting',
            qr: '',
            lastError: '',
          };
          notifyBaileysWaiters();
        }

        if (update.qr) {
          liveSocketState.qrAttempt += 1;
          if (liveSocketState.qrAttempt > 12 && !cleanPairPhone) {
            liveSocketState = {
              ...liveSocketState,
              status: 'idle',
              qr: '',
              lastError: 'QR code timed out before scanning. Click Refresh QR Code to scan again.',
            };
            try {
              sock.end(undefined);
            } catch {
              // Ignore
            }
            if (baileysSock === sock) baileysSock = null;
            notifyBaileysWaiters();
            return;
          }

          liveSocketState = {
            ...liveSocketState,
            status: 'qr_ready',
            qr: update.qr,
            qrGeneratedAt: new Date().toISOString(),
            lastError: '',
          };

          if (cleanPairPhone && !state.creds.registered && !requestedPairCodeOnce) {
            requestedPairCodeOnce = true;
            try {
              const code = await sock.requestPairingCode(cleanPairPhone);
              if (gen === baileysGeneration) {
                liveSocketState.pairingCode = String(code || '').trim();
              }
            } catch (pairErr) {
              if (gen === baileysGeneration) {
                liveSocketState.lastError =
                  pairErr instanceof Error ? pairErr.message : 'Unable to request pairing code.';
              }
            }
          }
          notifyBaileysWaiters();
        }

        if (update.connection === 'open') {
          baileysTransientRetries = 0;
          baileysSocketOpenedAt = Date.now();
          const jid = sock.user?.id || '';
          const rawDigits = jid.split(':')[0]?.split('@')[0] || '';
          const phone = normalizeWaPhone(rawDigits);
          const profileName = sock.user?.name || 'Khidmatul Ummah Shop';
          liveSocketState = {
            status: 'open',
            qr: '',
            qrGeneratedAt: '',
            pairingCode: '',
            connectedJid: jid,
            connectedPhone: phone,
            connectedName: profileName,
            lastError: '',
            qrAttempt: 0,
          };

          const nowIso = new Date().toISOString();
          whatsappSessionState = {
            loggedIn: true,
            businessNumber: phone || whatsappSessionState.businessNumber || '8801918335661',
            loginMethod: cleanPairPhone ? 'phone_otp' : 'qr_pairing',
            linkedDeviceName: `WhatsApp Linked Device (${profileName})`,
            loggedInBy: options?.initiatedByEmail || whatsappSessionState.loggedInBy || 'WhatsApp QR Scan',
            loggedInAt: nowIso,
            sessionToken: `WA-QR-${crypto.randomUUID().slice(0, 18)}`,
          };
          savePersistedWaStore();
          notifyBaileysWaiters();
        }

        if (update.connection === 'close') {
          await credsSaveChain;
          if (gen !== baileysGeneration || baileysSock !== sock) return;

          const statusCode = (
            update.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
          )?.output?.statusCode;
          const errMessage =
            update.lastDisconnect?.error instanceof Error
              ? update.lastDisconnect.error.message
              : 'WhatsApp socket closed.';

          if (
            statusCode === DisconnectReason.loggedOut ||
            statusCode === DisconnectReason.badSession ||
            statusCode === 401
          ) {
            clearBaileysAuthFolder();
            baileysSock = null;
            liveSocketState = {
              status: 'idle',
              qr: '',
              qrGeneratedAt: '',
              pairingCode: '',
              connectedJid: '',
              connectedPhone: '',
              connectedName: '',
              lastError: 'WhatsApp session was logged out or rejected. Click Refresh QR Code to pair again.',
              qrAttempt: 0,
            };
            whatsappSessionState = { ...defaultWaSession };
            savePersistedWaStore();
            notifyBaileysWaiters();
            return;
          }

          const hasPairedIdentity = Boolean(state.creds.registered || state.creds.me?.id);
          const isRestart = statusCode === DisconnectReason.restartRequired || statusCode === 515;
          const isRecoverableClose =
            statusCode === DisconnectReason.connectionClosed ||
            statusCode === DisconnectReason.connectionLost ||
            statusCode === DisconnectReason.timedOut ||
            statusCode === 408 ||
            statusCode === 428 ||
            statusCode === 500 ||
            statusCode === 503 ||
            statusCode === undefined;

          if ((isRestart || (hasPairedIdentity && isRecoverableClose) || (!hasPairedIdentity && isRecoverableClose)) && baileysTransientRetries < 5) {
            baileysTransientRetries += 1;
            liveSocketState = {
              ...liveSocketState,
              status: 'connecting',
              qr: '',
              lastError: '',
            };
            setTimeout(() => {
              if (gen === baileysGeneration) {
                void startBaileysSocket({
                  resetAuth: false,
                  initiatedByEmail: options?.initiatedByEmail,
                  isRetry: true,
                });
              }
            }, 900);
            return;
          }

          baileysSock = null;
          liveSocketState = {
            ...liveSocketState,
            status: 'error',
            qr: '',
            lastError: errMessage,
          };
          notifyBaileysWaiters();
        }
      });

      const ingestContact = (c: { id?: string; name?: string | null; notify?: string | null; verifiedName?: string | null; phoneNumber?: string | null; lid?: string | null }) => {
        if (!c.id) return;
        const label = (c.name || c.verifiedName || c.notify || '').trim();
        if (c.lid && c.phoneNumber) {
          lidToPnMap.set(c.lid, c.phoneNumber);
        }
        const identity = resolveChatIdentity(c.id, c.phoneNumber);
        if (label) {
          whatsappContactsMap.set(c.id, label);
          if (identity) {
            whatsappContactsMap.set(identity.chatId, label);
            const existingChat = whatsappLiveChatsMap.get(identity.chatId);
            if (existingChat && (existingChat.name.startsWith('+') || existingChat.name === identity.chatId)) {
              existingChat.name = label;
            }
          }
        }
      };

      const extractQuotedContext = (m: Record<string, any> | null | undefined) => {
        if (!m || typeof m !== 'object') return null;
        const unwrapped =
          m.ephemeralMessage?.message ||
          m.viewOnceMessage?.message ||
          m.viewOnceMessageV2?.message ||
          m.editedMessage?.message?.protocolMessage?.editedMessage ||
          m.editedMessage?.message ||
          m;
        const ctx =
          unwrapped.extendedTextMessage?.contextInfo ||
          unwrapped.imageMessage?.contextInfo ||
          unwrapped.videoMessage?.contextInfo ||
          unwrapped.audioMessage?.contextInfo ||
          unwrapped.documentMessage?.contextInfo ||
          unwrapped.stickerMessage?.contextInfo;
        if (!ctx?.stanzaId && !ctx?.quotedMessage) return null;
        const qText = extractWaMessageText(ctx.quotedMessage) || '[Message]';
        const participantRaw = String(ctx.participant || '').split('@')[0]?.split(':')[0] || '';
        const qSender =
          whatsappContactsMap.get(ctx.participant || '') ||
          (participantRaw ? `+${normalizeWaPhone(participantRaw) || participantRaw}` : 'Customer');
        return {
          quotedMessageId: ctx.stanzaId ? String(ctx.stanzaId) : undefined,
          quotedText: qText.slice(0, 240),
          quotedSender: qSender,
        };
      };

      const applyWaReaction = (targetWaId: string, emoji: string, sender: string, fromMe: boolean) => {
        if (!targetWaId) return false;
        const targetMsg = whatsappChatMessages.find((item) => item.waMessageId === targetWaId || item.id === targetWaId);
        if (!targetMsg) return false;
        const nextList = Array.isArray(targetMsg.reactions) ? [...targetMsg.reactions] : [];
        const filtered = nextList.filter((r) => !(r.sender === sender && Boolean(r.fromMe) === fromMe));
        if (emoji) {
          filtered.push({ emoji, sender, fromMe });
        }
        targetMsg.reactions = filtered;
        return true;
      };

      const ingestMessageRecord = (msg: any): boolean => {
        const rawJid = msg?.key?.remoteJid || '';
        const altJid = msg?.key?.remoteJidAlt || '';
        const identity = resolveChatIdentity(rawJid, altJid);
        if (!identity) return false;

        const unwrapped =
          msg?.message?.ephemeralMessage?.message ||
          msg?.message?.viewOnceMessage?.message ||
          msg?.message?.viewOnceMessageV2?.message ||
          msg?.message;
        if (unwrapped?.reactionMessage) {
          const targetId = String(unwrapped.reactionMessage.key?.id || '');
          const emoji = String(unwrapped.reactionMessage.text || '');
          const senderLabel = msg.key?.fromMe
            ? 'You'
            : msg.pushName ||
              whatsappContactsMap.get(identity.chatId) ||
              (identity.phone ? `+${identity.phone}` : 'Customer');
          return applyWaReaction(targetId, emoji, senderLabel, Boolean(msg.key?.fromMe));
        }

        const textBody = extractWaMessageText(msg.message);
        if (!textBody) return false;

        const waId = msg?.key?.id || '';
        if (waId && whatsappChatMessages.some((item) => item.waMessageId === waId)) {
          return false;
        }

        const quoted = extractQuotedContext(msg.message);
        const tsMs = extractWaTimestampMs(msg.messageTimestamp);
        const tsIso = new Date(tsMs).toISOString();
        const senderLabel = msg.key?.fromMe
          ? 'Shop WhatsApp'
          : msg.pushName ||
            whatsappContactsMap.get(identity.jid) ||
            whatsappContactsMap.get(identity.chatId) ||
            (identity.phone ? `+${identity.phone}` : identity.chatId);

        if (!msg.key?.fromMe && msg.pushName && !identity.isGroup) {
          whatsappContactsMap.set(identity.chatId, msg.pushName);
        }

        whatsappChatMessages.push({
          id: `wa-live-${tsMs}-${crypto.randomUUID().slice(0, 6)}`,
          phone: identity.chatId,
          jid: identity.jid,
          direction: msg.key?.fromMe ? 'outbound' : 'inbound',
          senderName: senderLabel,
          text: textBody,
          timestamp: tsIso,
          mode: 'baileys_live',
          waMessageId: waId || undefined,
          ...(quoted || {}),
          status: msg.key?.fromMe ? 'delivered' : undefined,
        });

        upsertLiveChatSummary({
          chatId: identity.chatId,
          jid: identity.jid,
          phone: identity.phone,
          isGroup: identity.isGroup,
          name: !msg.key?.fromMe && !identity.isGroup ? msg.pushName || undefined : undefined,
          lastMessageText: textBody,
          lastTimestamp: tsMs,
        });
        return true;
      };

      sock.ev.on('lid-mapping.update', ({ lid, pn }) => {
        if (lid && pn) lidToPnMap.set(lid, pn);
      });

      sock.ev.on('contacts.upsert', (contacts) => {
        if (gen !== baileysGeneration) return;
        contacts.forEach((c) => ingestContact(c));
        savePersistedWaStore();
      });

      sock.ev.on('contacts.update', (contacts) => {
        if (gen !== baileysGeneration) return;
        contacts.forEach((c) => ingestContact(c));
      });

      sock.ev.on('chats.upsert', (chats) => {
        if (gen !== baileysGeneration) return;
        chats.forEach((ch) => {
          const identity = resolveChatIdentity(ch.id, (ch as { pnJid?: string }).pnJid);
          if (!identity) return;
          const tsMs = ch.conversationTimestamp
            ? Number(ch.conversationTimestamp) * 1000
            : Date.now();
          upsertLiveChatSummary({
            chatId: identity.chatId,
            jid: identity.jid,
            phone: identity.phone,
            isGroup: identity.isGroup,
            name: (ch.name || '').trim() || undefined,
            unreadCount: typeof ch.unreadCount === 'number' ? ch.unreadCount : undefined,
            lastTimestamp: tsMs,
          });
        });
        savePersistedWaStore();
      });

      sock.ev.on('chats.update', (updates) => {
        if (gen !== baileysGeneration) return;
        updates.forEach((u) => {
          if (!u.id) return;
          const identity = resolveChatIdentity(u.id);
          if (!identity) return;
          const tsMs = u.conversationTimestamp ? Number(u.conversationTimestamp) * 1000 : 0;
          upsertLiveChatSummary({
            chatId: identity.chatId,
            jid: identity.jid,
            phone: identity.phone,
            isGroup: identity.isGroup,
            name: (u.name || '').trim() || undefined,
            unreadCount: typeof u.unreadCount === 'number' ? u.unreadCount : undefined,
            lastTimestamp: tsMs,
          });
        });
        savePersistedWaStore();
      });

      sock.ev.on('messaging-history.set', ({ chats, contacts, messages, lidPnMappings }) => {
        if (gen !== baileysGeneration) return;
        (lidPnMappings || []).forEach((m) => {
          if (m.lid && m.pn) lidToPnMap.set(m.lid, m.pn);
        });
        contacts.forEach((c) => ingestContact(c));
        chats.forEach((ch) => {
          const identity = resolveChatIdentity(ch.id, (ch as { pnJid?: string }).pnJid);
          if (!identity) return;
          const tsMs = ch.conversationTimestamp
            ? Number(ch.conversationTimestamp) * 1000
            : 0;
          upsertLiveChatSummary({
            chatId: identity.chatId,
            jid: identity.jid,
            phone: identity.phone,
            isGroup: identity.isGroup,
            name: (ch.name || '').trim() || undefined,
            unreadCount: typeof ch.unreadCount === 'number' ? ch.unreadCount : 0,
            lastTimestamp: tsMs,
          });
        });
        messages.slice(-400).forEach((m) => {
          ingestMessageRecord(m);
        });
        savePersistedWaStore();
      });

      sock.ev.on('presence.update', ({ id, presences }) => {
        if (gen !== baileysGeneration || !id) return;
        const identity = resolveChatIdentity(id);
        if (!identity) return;
        const statuses = Object.values(presences || {}).map((p) => p?.lastKnownPresence);
        if (statuses.includes('composing') || statuses.includes('recording')) {
          activeComposingChatsMap.set(identity.chatId, Date.now());
        } else {
          activeComposingChatsMap.delete(identity.chatId);
        }
      });

      sock.ev.on('messages.reaction', (reactions) => {
        if (gen !== baileysGeneration) return;
        let changed = false;
        for (const r of reactions) {
          const waId = String(r.key?.id || '');
          const emoji = String(r.reaction?.text || '');
          const remote = String(r.key?.remoteJid || '');
          const identity = resolveChatIdentity(remote);
          const fromMe = Boolean(r.reaction?.key?.fromMe);
          const sender = fromMe
            ? 'You'
            : (identity && whatsappContactsMap.get(identity.chatId)) || 'Customer';
          if (applyWaReaction(waId, emoji, sender, fromMe)) {
            changed = true;
          }
        }
        if (changed) savePersistedWaStore();
      });

      sock.ev.on('messages.update', (updates) => {
        if (gen !== baileysGeneration) return;
        let changed = false;
        for (const u of updates) {
          const waId = String(u.key?.id || '');
          const statusNum = u.update?.status;
          if (!waId || typeof statusNum !== 'number') continue;
          const target = whatsappChatMessages.find((m) => m.waMessageId === waId);
          if (target) {
            if (statusNum >= 4) target.status = 'read';
            else if (statusNum >= 3 && target.status !== 'read') target.status = 'delivered';
            changed = true;
          }
        }
        if (changed) savePersistedWaStore();
      });

      sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (gen !== baileysGeneration || (type !== 'notify' && type !== 'append')) return;
        let added = 0;
        for (const msg of messages) {
          const rawJid = msg?.key?.remoteJid || '';
          let altJid = msg?.key?.remoteJidAlt || '';
          if (rawJid.endsWith('@lid') && !altJid && !lidToPnMap.has(rawJid)) {
            try {
              const resolvedPn = await sock.signalRepository?.lidMapping?.getPNForLID?.(rawJid);
              if (resolvedPn) {
                altJid = resolvedPn;
                lidToPnMap.set(rawJid, resolvedPn);
              }
            } catch {
              // Ignore lookup failure
            }
          }

          const wasInserted = ingestMessageRecord(msg);
          if (wasInserted) added++;

          const waId = String(msg?.key?.id || '');
          if (waId && botSentWaMessageIds.has(waId)) continue;
          if (waId && botProcessedWaMessageIds.has(waId)) continue;

          const identity = resolveChatIdentity(rawJid, altJid);
          const textBody = extractWaMessageText(msg.message);
          if (!identity || identity.isGroup || !textBody) continue;

          const myOwnPhone = normalizeWaPhone(
            liveSocketState.connectedPhone || whatsappSessionState.businessNumber
          );
          const isSelfChat = Boolean(myOwnPhone && identity.chatId === myOwnPhone);
          const isFromCustomer = !msg.key?.fromMe;
          if (!isFromCustomer && !isSelfChat) continue;

          const tsMs = extractWaTimestampMs(msg.messageTimestamp);
          const isFresh =
            Date.now() - tsMs < 300_000 &&
            (type === 'notify' || tsMs >= baileysSocketOpenedAt - 180_000);
          if (!isFresh) continue;

          if (waId) {
            botProcessedWaMessageIds.add(waId);
            if (botProcessedWaMessageIds.size > 2000) {
              const firstKey = botProcessedWaMessageIds.values().next().value;
              if (firstKey) botProcessedWaMessageIds.delete(firstKey);
            }
          }

          void processIncomingMessageForChatOrder({
            chatId: identity.chatId,
            jid: identity.jid,
            phone: identity.phone,
            senderName:
              msg.pushName ||
              whatsappContactsMap.get(identity.chatId) ||
              (identity.phone ? `+${identity.phone}` : 'Customer'),
            text: textBody,
            allowBotReply: true,
          });
        }
        if (added > 0) savePersistedWaStore();
      });
    } catch (err) {
      liveSocketState = {
        ...liveSocketState,
        status: 'error',
        qr: '',
        lastError: err instanceof Error ? err.message : 'Unable to start WhatsApp Web socket.',
      };
      notifyBaileysWaiters();
    }
  }

  async function sendViaLiveBaileys(
    targetPhoneOrJid: string,
    text: string,
    options?: {
      fallbackPhone?: string;
      simulateTyping?: boolean;
      quotedMessageId?: string;
      quotedFromMe?: boolean;
      quotedText?: string;
      imageUrl?: string;
    }
  ): Promise<{ sent: boolean; waMessageId?: string; error?: string }> {
    if (liveSocketState.status === 'connecting') {
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, 4000);
        baileysQrListeners.push(() => {
          clearTimeout(t);
          resolve();
        });
      });
    }
    if (!baileysSock || liveSocketState.status !== 'open') {
      return { sent: false, error: 'WhatsApp socket is not connected yet.' };
    }
    const rawTarget = String(targetPhoneOrJid || '').trim();
    const candidates: string[] = [];
    if (rawTarget.includes('@')) {
      candidates.push(rawTarget);
      if (options?.fallbackPhone) {
        const cleanFallback = normalizeWaPhone(options.fallbackPhone);
        if (cleanFallback) {
          const pnJid = `${cleanFallback}@s.whatsapp.net`;
          if (!candidates.includes(pnJid)) candidates.push(pnJid);
        }
      }
    } else {
      const cleanPhone = normalizeWaPhone(rawTarget || options?.fallbackPhone);
      if (!cleanPhone) return { sent: false, error: 'Invalid recipient phone number.' };
      const existingChat = whatsappLiveChatsMap.get(cleanPhone);
      const pnJid = `${cleanPhone}@s.whatsapp.net`;
      candidates.push(pnJid);
      if (existingChat?.jid && existingChat.jid !== pnJid) {
        candidates.push(existingChat.jid);
      }
    }

    let imageBuffer: Buffer | null = null;
    if (options?.imageUrl) {
      try {
        if (options.imageUrl.startsWith('data:image/')) {
          const base64Part = options.imageUrl.split(',')[1] || '';
          if (base64Part) imageBuffer = Buffer.from(base64Part, 'base64');
        } else if (options.imageUrl.startsWith('/')) {
          const localPath = path.resolve(__dirname, options.imageUrl.replace(/^\/+/, ''));
          if (fs.existsSync(localPath)) {
            imageBuffer = fs.readFileSync(localPath);
          }
        } else if (/^https?:\/\//i.test(options.imageUrl)) {
          const imgResp = await fetch(options.imageUrl);
          if (imgResp.ok) {
            imageBuffer = Buffer.from(await imgResp.arrayBuffer());
          }
        }
      } catch {
        imageBuffer = null;
      }
    }

    let lastErr = '';
    for (const targetJid of candidates) {
      try {
        if (options?.simulateTyping) {
          await Promise.race([
            baileysSock.sendPresenceUpdate('composing', targetJid).catch(() => undefined),
            new Promise((r) => setTimeout(r, 1200)),
          ]);
          await new Promise((r) => setTimeout(r, 350));
        }
        const quotedOpt = options?.quotedMessageId
          ? {
              quoted: {
                key: {
                  remoteJid: targetJid,
                  fromMe: Boolean(options.quotedFromMe),
                  id: options.quotedMessageId,
                },
                message: { conversation: options.quotedText || '' },
              } as any,
            }
          : undefined;
        const payload = imageBuffer
          ? { image: imageBuffer, caption: text || '' }
          : { text };
        const result = await baileysSock.sendMessage(targetJid, payload, quotedOpt);
        if (result?.key?.id) {
          botSentWaMessageIds.add(result.key.id);
          if (botSentWaMessageIds.size > 1500) {
            const firstId = botSentWaMessageIds.values().next().value;
            if (firstId) botSentWaMessageIds.delete(firstId);
          }
        }
        if (options?.simulateTyping) {
          void baileysSock.sendPresenceUpdate('paused', targetJid).catch(() => undefined);
        }
        return { sent: true, waMessageId: result?.key?.id || undefined };
      } catch (err) {
        lastErr = err instanceof Error ? err.message : 'Live WhatsApp socket send failed.';
      }
    }
    return {
      sent: false,
      error: lastErr || 'Live WhatsApp socket send failed.',
    };
  }

  async function processIncomingMessageForChatOrder(params: {
    chatId: string;
    jid: string;
    phone: string;
    senderName: string;
    text: string;
    allowBotReply: boolean;
    bypassDedup?: boolean;
  }): Promise<{ replied: boolean; replyText?: string; error?: string }> {
    const cleanText = String(params.text || '').trim();
    if (!cleanText || cleanText.startsWith('[')) return { replied: false };

    // Deduplicate rapid identical message processing within 4 seconds (never block distinct follow-up questions)
    const prevSig = botReplySignatureMap.get(params.chatId);
    const normSigText = cleanText.toLowerCase();
    if (!params.bypassDedup && prevSig && prevSig.text === normSigText && Date.now() - prevSig.at < 4_000) {
      return { replied: false };
    }

    const existingCtx = waChatDraftContextMap.get(params.chatId);
    const activeCtx =
      existingCtx && Date.now() - existingCtx.updatedAt < 20 * 60_000 ? existingCtx : null;

    const parsed = parseWhatsAppOrderMessage({
      message: cleanText,
      senderName: params.senderName,
      senderPhone: params.phone,
      products: waCatalogProducts,
      coupons: waCoupons,
    });

    const dispatchAutoReply = async (replyText: string, orderCode?: string) => {
      if (!params.allowBotReply) return { replied: false, replyText };
      botReplySignatureMap.set(params.chatId, { text: normSigText, at: Date.now() });
      activeComposingChatsMap.set(params.chatId, Date.now());
      const sent = await sendViaLiveBaileys(params.jid || params.phone, replyText, {
        fallbackPhone: params.phone,
        simulateTyping: true,
      });
      activeComposingChatsMap.delete(params.chatId);

      if (sent.sent) {
        whatsappChatMessages.push({
          id: `wa-bot-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
          phone: params.chatId,
          jid: params.jid,
          direction: 'outbound',
          senderName: `${waStoreName} Auto-Reply`,
          text: replyText,
          timestamp: new Date().toISOString(),
          mode: 'baileys_live',
          orderCode,
          waMessageId: sent.waMessageId,
        });
        upsertLiveChatSummary({
          chatId: params.chatId,
          jid: params.jid,
          phone: params.phone,
          isGroup: false,
          lastMessageText: replyText,
          lastTimestamp: Date.now(),
        });
        savePersistedWaStore();
        return { replied: true, replyText };
      }
      if (sent.error) {
        liveSocketState.lastError = `Auto-reply failed for ${params.chatId}: ${sent.error}`;
      }
      return { replied: false, replyText, error: sent.error };
    };

    // 1. How-to-order / SMS order format & required fields guide
    if (parsed.isHowToOrderInquiry) {
      if (!params.allowBotReply || !chatOrderBotEnabled) return { replied: false };
      const replyText = buildHowToOrderGuideMessage({
        products: waCatalogProducts,
        storeName: waStoreName,
        zones: waDeliveryZones,
        freeDeliveryThreshold: waFreeDeliveryThreshold,
        coupons: waCoupons,
      });
      return dispatchAutoReply(replyText);
    }

    // 2. Catalog / Greeting / Product / Honey & Jaggery multi-item price inquiry
    if (parsed.isCatalogInquiry) {
      if (!params.allowBotReply || !chatOrderBotEnabled) return { replied: false };
      const replyText = buildTargetedPriceReplyMessage({
        matchedProducts: parsed.matchedProducts,
        allProducts: waCatalogProducts,
        storeName: waStoreName,
        zones: waDeliveryZones,
        freeDeliveryThreshold: waFreeDeliveryThreshold,
        coupons: waCoupons,
        isGreeting: parsed.isGreetingInquiry,
      });
      return dispatchAutoReply(replyText);
    }

    // 3. Delivery charges, courier & payment method inquiry
    if (parsed.isDeliveryInquiry) {
      if (!params.allowBotReply || !chatOrderBotEnabled) return { replied: false };
      const replyText = buildDeliveryAndHelpReplyMessage({
        storeName: waStoreName,
        zones: waDeliveryZones,
        freeDeliveryThreshold: waFreeDeliveryThreshold,
        coupons: waCoupons,
      });
      return dispatchAutoReply(replyText);
    }

    // 3. Check if this continues an ongoing multi-turn SMS order (e.g. customer just replied with address/phone)
    const looksLikeContinuation =
      Boolean(activeCtx) &&
      (parsed.isOrderIntent ||
        Boolean(parsed.address) ||
        parsed.phone.length >= 10 ||
        parsed.district !== 'Dhaka');

    if (!parsed.isOrderIntent && !looksLikeContinuation) {
      // 4. Smart welcome/assist auto-reply so unrecognized greetings/messages never go unanswered
      if (!params.allowBotReply || !chatOrderBotEnabled) return { replied: false };
      const lastFallbackAt = genericFallbackCooldownMap.get(params.chatId) || 0;
      if (!params.bypassDedup && Date.now() - lastFallbackAt < 3 * 60_000) {
        return { replied: false };
      }
      genericFallbackCooldownMap.set(params.chatId, Date.now());
      const replyText = buildWelcomeAssistReplyMessage({
        senderName: params.senderName,
        storeName: waStoreName,
        coupons: waCoupons,
      });
      return dispatchAutoReply(replyText);
    }

    // Merge multi-turn items & fields
    const mergedItemMap = new Map<string, ParsedChatOrderItem>();
    for (const prevItem of activeCtx?.items || []) {
      mergedItemMap.set(`${prevItem.productId}::${prevItem.variantId}`, { ...prevItem });
    }
    for (const newItem of parsed.items) {
      const k = `${newItem.productId}::${newItem.variantId}`;
      const cur = mergedItemMap.get(k);
      if (cur) {
        cur.quantity += newItem.quantity;
      } else {
        mergedItemMap.set(k, { ...newItem });
      }
    }

    const mergedItems = Array.from(mergedItemMap.values());
    const mergedName =
      parsed.customerName !== (params.senderName || 'WhatsApp Customer')
        ? parsed.customerName
        : activeCtx?.customerName || parsed.customerName;
    const mergedPhone = parsed.phone || activeCtx?.phone || params.phone || '';
    const mergedDistrict =
      parsed.district !== 'Dhaka' || !activeCtx?.district
        ? parsed.district
        : activeCtx.district;
    const mergedAddress = parsed.address || activeCtx?.address || '';
    const mergedPayment =
      parsed.paymentMethod !== 'cod'
        ? parsed.paymentMethod
        : activeCtx?.paymentMethod || parsed.paymentMethod;
    const mergedCouponCandidate = parsed.couponCode || activeCtx?.couponCode || '';
    const mergedRawMessages = [...(activeCtx?.rawMessages || []), cleanText].slice(-4);

    // Strictly compute live website rate, coupon discount, and website delivery charge
    const mergedSubtotal = mergedItems.reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1),
      0
    );
    const { couponCode: appliedCoupon, discount: appliedDiscount } = computeCouponDiscountForOrder(
      mergedSubtotal,
      mergedCouponCandidate,
      waCoupons
    );
    const { deliveryZone, deliveryCharge } = computeDeliveryChargeForDistrict(
      mergedDistrict,
      Math.max(0, mergedSubtotal - appliedDiscount),
      waDeliveryZones,
      waFreeDeliveryThreshold
    );
    const effectiveDelivery = mergedItems.length > 0 ? deliveryCharge : 0;
    const grandTotal = Math.max(0, mergedSubtotal - appliedDiscount + effectiveDelivery);
    const isComplete =
      mergedItems.length > 0 &&
      mergedPhone.replace(/[^0-9]/g, '').length >= 10 &&
      mergedAddress.trim().length >= 3;

    let assignedOrderCode = '';
    if (isComplete) {
      assignedOrderCode = `KU-W${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
      waChatDraftContextMap.delete(params.chatId);
    } else {
      waChatDraftContextMap.set(params.chatId, {
        customerName: mergedName,
        phone: mergedPhone,
        district: mergedDistrict,
        address: mergedAddress,
        items: mergedItems,
        paymentMethod: mergedPayment,
        couponCode: appliedCoupon,
        rawMessages: mergedRawMessages,
        updatedAt: Date.now(),
      });
    }

    const combinedRaw = mergedRawMessages.join('\n').slice(0, 1500);
    // Replace recent pending draft for same chat if updating multi-turn order, otherwise create new
    const existingPendingIdx = !isComplete
      ? whatsappChatOrders.findIndex(
          (d) =>
            d.chatId === params.chatId &&
            d.status === 'pending_review' &&
            Date.now() - new Date(d.createdAt).getTime() < 20 * 60_000
        )
      : whatsappChatOrders.findIndex(
          (d) =>
            d.chatId === params.chatId &&
            d.status === 'pending_review' &&
            Date.now() - new Date(d.createdAt).getTime() < 20 * 60_000
        );

    const draftObj: WhatsAppChatOrderDraft = {
      id:
        existingPendingIdx >= 0
          ? whatsappChatOrders[existingPendingIdx].id
          : `wco-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      chatId: params.chatId,
      jid: params.jid,
      phone: params.phone,
      senderName: params.senderName,
      rawMessage: combinedRaw,
      parsedCustomerName: mergedName,
      parsedPhone: mergedPhone,
      parsedDistrict: mergedDistrict,
      parsedAddress: mergedAddress,
      parsedItems: mergedItems,
      parsedSubtotal: mergedSubtotal,
      parsedCouponCode: appliedCoupon || undefined,
      parsedDiscount: appliedDiscount || undefined,
      parsedDeliveryCharge: effectiveDelivery,
      parsedTotal: grandTotal,
      paymentMethod: mergedPayment,
      intent: 'order_request',
      status: isComplete && autoConfirmCompleteChatOrders ? 'ready_for_website' : 'pending_review',
      convertedOrderCode: assignedOrderCode || undefined,
      createdAt: new Date().toISOString(),
    };

    const duplicate = whatsappChatOrders.some(
      (d) =>
        d.chatId === params.chatId &&
        d.rawMessage === combinedRaw &&
        Date.now() - new Date(d.createdAt).getTime() < 30_000
    );
    if (!duplicate) {
      if (existingPendingIdx >= 0) {
        whatsappChatOrders[existingPendingIdx] = draftObj;
      } else {
        whatsappChatOrders.unshift(draftObj);
      }
      if (whatsappChatOrders.length > 120) whatsappChatOrders.length = 120;
      savePersistedWaStore();
    }

    if (!params.allowBotReply || !chatOrderBotEnabled) return { replied: false };
    if (!baileysSock || (liveSocketState.status !== 'open' && liveSocketState.status !== 'connecting')) {
      return { replied: false };
    }

    const itemLines =
      mergedItems.length > 0
        ? mergedItems
            .map(
              (i, idx) =>
                `${idx + 1}. ${i.productName} (${i.weight}) × ${i.quantity} = ৳${(
                  i.price * i.quantity
                ).toLocaleString()}`
            )
            .join('\n')
        : '• প্রোডাক্ট নির্বাচন করা হয়নি';

    let replyText = '';
    if (isComplete && assignedOrderCode) {
      const origin = lastKnownPublicOrigin || process.env.APP_URL || `http://localhost:${PORT}`;
      replyText = [
        `*${waStoreName} — Website Order Confirmed!*`,
        `Order ID: *#${assignedOrderCode}*`,
        `Status: *${autoConfirmCompleteChatOrders ? 'Order Placed (Website Rate)' : 'Pending Confirmation'}*`,
        ``,
        `*Customer:* ${mergedName}`,
        `*Phone:* ${mergedPhone}`,
        `*Address:* ${mergedAddress}, ${mergedDistrict}`,
        ``,
        `*Items (Live Website Rate):*`,
        itemLines,
        ``,
        `Subtotal: ৳${mergedSubtotal.toLocaleString()}`,
        appliedDiscount > 0 ? `Discount (${appliedCoupon}): -৳${appliedDiscount.toLocaleString()}` : '',
        `Delivery (${deliveryZone}): ${effectiveDelivery === 0 ? 'FREE' : `৳${effectiveDelivery}`}`,
        `*Grand Total: ৳${grandTotal.toLocaleString()}*`,
        `Payment: ${mergedPayment.toUpperCase()}`,
        ``,
        `Track Live Order: ${origin}/?track=${encodeURIComponent(assignedOrderCode)}`,
        `জাযাকাল্লাহু খাইরান! ওয়েবসাইটের রেট অনুযায়ী আপনার অর্ডারটি গ্রহণ করা হয়েছে।`,
      ]
        .filter(Boolean)
        .join('\n');
    } else {
      const missingParts: string[] = [];
      if (mergedItems.length === 0) missingParts.push('পণ্যের নাম ও পরিমাণ (যেমন: #1 500g x 1 বা Family Box x 1)');
      if (!mergedAddress || mergedAddress.length < 3) missingParts.push('পূর্ণ ডেলিভারি ঠিকানা ও জেলা');
      if (!mergedPhone || mergedPhone.replace(/[^0-9]/g, '').length < 10) missingParts.push('মোবাইল নাম্বার');

      replyText = [
        `*Assalamu Alaikum ${mergedName}!*`,
        `${waStoreName}-এ ওয়েবসাইট রেট অনুযায়ী আপনার অর্ডার হিসাব:`,
        ``,
        itemLines,
        mergedItems.length > 0 ? `Subtotal: ৳${mergedSubtotal.toLocaleString()}` : '',
        appliedDiscount > 0 ? `Discount (${appliedCoupon}): -৳${appliedDiscount}` : '',
        mergedItems.length > 0
          ? `Delivery (${deliveryZone}): ${effectiveDelivery === 0 ? 'FREE' : `৳${effectiveDelivery}`}`
          : '',
        mergedItems.length > 0 ? `*Estimated Total: ৳${grandTotal.toLocaleString()}*` : '',
        ``,
        missingParts.length > 0
          ? `অর্ডারটি সাথে সাথে ওয়েবসাইটে কনফার্ম করতে দয়া করে *${missingParts.join(' ও ')}* লিখে রিপ্লাই করুন।`
          : `আপনার অর্ডারটি দ্রুত কনফার্ম করা হচ্ছে।`,
      ]
        .filter(Boolean)
        .join('\n');
    }

    botReplySignatureMap.set(params.chatId, { text: normSigText, at: Date.now() });
    activeComposingChatsMap.set(params.chatId, Date.now());
    const sent = await sendViaLiveBaileys(params.jid || params.phone, replyText, {
      fallbackPhone: params.phone,
      simulateTyping: true,
    });
    activeComposingChatsMap.delete(params.chatId);

    if (sent.sent) {
      const nowIso = new Date().toISOString();
      whatsappChatMessages.push({
        id: `wa-bot-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
        phone: params.chatId,
        jid: params.jid,
        direction: 'outbound',
        senderName: `${waStoreName} Auto-Reply`,
        text: replyText,
        timestamp: nowIso,
        mode: 'baileys_live',
        orderCode: assignedOrderCode || undefined,
        waMessageId: sent.waMessageId,
      });
      upsertLiveChatSummary({
        chatId: params.chatId,
        jid: params.jid,
        phone: params.phone,
        isGroup: false,
        lastMessageText: replyText,
        lastTimestamp: Date.now(),
      });
      savePersistedWaStore();
      return { replied: true, replyText };
    }
    if (sent.error) {
      liveSocketState.lastError = `Auto-reply failed for ${params.chatId}: ${sent.error}`;
    }
    return { replied: false, replyText, error: sent.error };
  }

  if (hasBaileysCredentials()) {
    void startBaileysSocket({ resetAuth: false });
  }

  app.get('/api/whatsapp/status', requireAdmin, (req, res) => {
    const host = req.get('host');
    if (host && !process.env.APP_URL) {
      const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
      lastKnownPublicOrigin = `${proto}://${host}`;
    }
    const accessTokenPresent = Boolean(process.env.WHATSAPP_ACCESS_TOKEN);
    const envPhoneIdPresent = Boolean(process.env.WHATSAPP_PHONE_NUMBER_ID);
    const hasCreds = hasBaileysCredentials();
    if (!hasCreds && liveSocketState.status !== 'open' && whatsappSessionState.loggedIn) {
      whatsappSessionState = { ...defaultWaSession };
      savePersistedWaStore();
    }
    const composingChatIds = Array.from(activeComposingChatsMap.entries())
      .filter(([, at]) => Date.now() - at < 10_000)
      .map(([id]) => id);
    res.json({
      cloudApiConfigured: accessTokenPresent && envPhoneIdPresent,
      accessTokenPresent,
      envPhoneIdPresent,
      hasCredentials: hasCreds,
      webhookVerifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'khidmatul-whatsapp-verify',
      session: whatsappSessionState,
      composingChatIds,
      liveSocket: {
        status: liveSocketState.status,
        qr: liveSocketState.qr,
        qrGeneratedAt: liveSocketState.qrGeneratedAt,
        pairingCode: liveSocketState.pairingCode,
        connectedPhone: liveSocketState.connectedPhone,
        connectedName: liveSocketState.connectedName,
        lastError: liveSocketState.lastError,
      },
      recentLogs: whatsappDispatchLogs.slice(0, 30),
    });
  });

  app.post('/api/whatsapp/qr/start', requireAdmin, rateLimit(40, 60_000), async (req: AuthedRequest, res) => {
    try {
      const { forceNew = false, pairingPhone } = (req.body || {}) as {
        forceNew?: boolean;
        pairingPhone?: string;
      };

      if (liveSocketState.status === 'open' && !forceNew) {
        res.json({
          ok: true,
          liveSocket: liveSocketState,
          session: whatsappSessionState,
        });
        return;
      }

      if (liveSocketState.status === 'qr_ready' && liveSocketState.qr && !forceNew && !pairingPhone) {
        res.json({
          ok: true,
          liveSocket: {
            status: liveSocketState.status,
            qr: liveSocketState.qr,
            qrGeneratedAt: liveSocketState.qrGeneratedAt,
            pairingCode: liveSocketState.pairingCode,
            connectedPhone: liveSocketState.connectedPhone,
            connectedName: liveSocketState.connectedName,
            lastError: liveSocketState.lastError,
          },
          session: whatsappSessionState,
        });
        return;
      }

      if (liveSocketState.status === 'connecting' && baileysSock && !forceNew && !pairingPhone) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 6500);
          baileysQrListeners.push(() => {
            clearTimeout(timer);
            resolve();
          });
        });
        res.json({
          ok: true,
          liveSocket: {
            status: liveSocketState.status,
            qr: liveSocketState.qr,
            qrGeneratedAt: liveSocketState.qrGeneratedAt,
            pairingCode: liveSocketState.pairingCode,
            connectedPhone: liveSocketState.connectedPhone,
            connectedName: liveSocketState.connectedName,
            lastError: liveSocketState.lastError,
          },
          session: whatsappSessionState,
        });
        return;
      }

      const waitPromise = new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 7500);
        baileysQrListeners.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });

      void startBaileysSocket({
        resetAuth: Boolean(forceNew) || !hasBaileysCredentials(),
        pairingPhone,
        initiatedByEmail: req.user?.email || 'Admin',
      });

      await waitPromise;
      res.json({
        ok: true,
        liveSocket: {
          status: liveSocketState.status,
          qr: liveSocketState.qr,
          qrGeneratedAt: liveSocketState.qrGeneratedAt,
          pairingCode: liveSocketState.pairingCode,
          connectedPhone: liveSocketState.connectedPhone,
          connectedName: liveSocketState.connectedName,
          lastError: liveSocketState.lastError,
        },
        session: whatsappSessionState,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to start WhatsApp QR login.',
      });
    }
  });

  app.post('/api/whatsapp/qr/logout', requireAdmin, async (_req, res) => {
    try {
      baileysGeneration += 1;
      if (baileysSock) {
        await baileysSock.logout().catch(() => undefined);
        try {
          baileysSock.end(undefined);
        } catch {
          // Ignore
        }
        baileysSock = null;
      }
      clearBaileysAuthFolder();
      whatsappLiveChatsMap.clear();
      whatsappContactsMap.clear();
      lidToPnMap.clear();
      liveSocketState = {
        status: 'idle',
        qr: '',
        qrGeneratedAt: '',
        pairingCode: '',
        connectedJid: '',
        connectedPhone: '',
        connectedName: '',
        lastError: '',
        qrAttempt: 0,
      };
      whatsappSessionState = { ...defaultWaSession };
      savePersistedWaStore();
      res.json({ ok: true, liveSocket: liveSocketState, session: whatsappSessionState });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Logout failed.' });
    }
  });

  app.post('/api/whatsapp/login-session', requireAdmin, rateLimit(30, 60_000), async (req: AuthedRequest, res) => {
    try {
      const {
        action = 'login',
        businessNumber,
        loginMethod = 'qr_pairing',
        deviceLabel,
        phoneNumberId,
      } = req.body as {
        action?: 'login' | 'logout';
        businessNumber?: string;
        loginMethod?: 'qr_pairing' | 'phone_otp' | 'cloud_api';
        deviceLabel?: string;
        phoneNumberId?: string;
      };

      if (action === 'logout') {
        baileysGeneration += 1;
        if (baileysSock) {
          await baileysSock.logout().catch(() => undefined);
          try {
            baileysSock.end(undefined);
          } catch {
            // Ignore
          }
          baileysSock = null;
        }
        clearBaileysAuthFolder();
        whatsappLiveChatsMap.clear();
        whatsappContactsMap.clear();
        lidToPnMap.clear();
        liveSocketState = {
          status: 'idle',
          qr: '',
          qrGeneratedAt: '',
          pairingCode: '',
          connectedJid: '',
          connectedPhone: '',
          connectedName: '',
          lastError: '',
          qrAttempt: 0,
        };
        whatsappSessionState = { ...defaultWaSession };
        savePersistedWaStore();
        res.json({ ok: true, session: whatsappSessionState, liveSocket: liveSocketState });
        return;
      }

      const cleanPhone = normalizeWaPhone(businessNumber);
      if (!cleanPhone || cleanPhone.length < 10) {
        res.status(400).json({ error: 'Valid shop WhatsApp mobile number is required (e.g. 01918335661).' });
        return;
      }
      if (loginMethod === 'cloud_api' && !String(phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()) {
        res.status(400).json({ error: 'Meta Phone Number ID is required for Cloud API login.' });
        return;
      }

      const ua = String(req.headers['user-agent'] || '');
      const inferredBrowser = ua.includes('Edg')
        ? 'Edge Browser'
        : ua.includes('Chrome')
        ? 'Chrome Browser'
        : ua.includes('Safari')
        ? 'Safari Browser'
        : 'Admin Web Client';
      const nowIso = new Date().toISOString();
      const adminEmail = req.user?.email || 'Admin';
      const tokenSig = crypto
        .createHmac('sha256', PAYMENT_SIGNING_SECRET)
        .update(`${adminEmail}|${cleanPhone}|${loginMethod}|${nowIso}`)
        .digest('hex')
        .slice(0, 24);

      whatsappSessionState = {
        loggedIn: true,
        businessNumber: cleanPhone,
        loginMethod,
        linkedDeviceName: String(deviceLabel || inferredBrowser).slice(0, 80),
        loggedInBy: adminEmail,
        loggedInAt: nowIso,
        sessionToken: `WA-SES-${tokenSig}`,
      };
      savePersistedWaStore();

      res.json({ ok: true, session: whatsappSessionState, liveSocket: liveSocketState });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to establish WhatsApp login session.' });
    }
  });

  app.post('/api/whatsapp/test-connection', requireAdmin, rateLimit(20, 60_000), async (req, res) => {
    try {
      const { toPhone, phoneNumberId } = req.body as {
        toPhone?: string;
        phoneNumberId?: string;
      };
      const cleanPhone = normalizeWaPhone(
        toPhone || whatsappSessionState.businessNumber || '8801918335661'
      );
      if (!cleanPhone) {
        res.status(400).json({ error: 'Enter a valid mobile number to run connection test.' });
        return;
      }
      const testText = `Khidmatul Ummah Shop — WhatsApp Admin Login Test (${new Date().toLocaleTimeString()}). Connection verified!`;

      const liveSent = await sendViaLiveBaileys(cleanPhone, testText);
      const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
      const resolvedPhoneId = (phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
      let sentViaCloudApi = false;
      let cloudError = liveSent.error || '';

      if (!liveSent.sent && accessToken && resolvedPhoneId) {
        try {
          const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(resolvedPhoneId)}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: cleanPhone,
              type: 'text',
              text: { body: testText },
            }),
          });
          if (resp.ok) {
            sentViaCloudApi = true;
          } else {
            cloudError = (await resp.text()).slice(0, 200);
          }
        } catch (err) {
          cloudError = err instanceof Error ? err.message : 'Cloud API check failed';
        }
      }

      res.json({
        ok: true,
        sentViaLiveDevice: liveSent.sent,
        cloudApiConfigured: Boolean(accessToken && resolvedPhoneId),
        sentViaCloudApi,
        cloudError: cloudError || undefined,
        waUrl: `https://wa.me/${cleanPhone}?text=${encodeURIComponent(testText)}`,
        webWaUrl: `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(testText)}`,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Connection test failed.' });
    }
  });

  app.get('/api/whatsapp/chats', requireAdmin, (req, res) => {
    const filterKey = String(req.query.phone || '').trim();
    const filterPhone = filterKey.includes('@') ? filterKey : normalizeWaPhone(filterKey);
    const list = filterPhone
      ? whatsappChatMessages.filter((m) => m.phone === filterPhone || m.jid === filterPhone)
      : whatsappChatMessages;
    const sortedChats = Array.from(whatsappLiveChatsMap.values()).sort(
      (a, b) => b.lastTimestamp - a.lastTimestamp
    );
    res.json({
      messages: list.slice(-500),
      chats: sortedChats,
      total: list.length,
    });
  });

  app.post('/api/whatsapp/record-incoming', requireAdmin, rateLimit(60, 60_000), (req, res) => {
    const { phone, senderName = 'Customer', message, orderCode } = req.body as {
      phone?: string;
      senderName?: string;
      message?: string;
      orderCode?: string;
    };
    const normalizedPhone = normalizeWaPhone(phone);
    const cleanText = String(message || '').trim();
    if (!normalizedPhone || !cleanText) {
      res.status(400).json({ error: 'Valid phone number and message text are required.' });
      return;
    }
    const item: WhatsAppChatMessage = {
      id: `wa-in-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      phone: normalizedPhone,
      direction: 'inbound',
      senderName: String(senderName || 'Customer').slice(0, 80),
      text: cleanText.slice(0, 2000),
      timestamp: new Date().toISOString(),
      mode: 'manual_reply',
      orderCode,
    };
    whatsappChatMessages.push(item);
    savePersistedWaStore();
    res.json({ ok: true, item });
  });

  // Meta WhatsApp Cloud API Webhook (for real-time two-way incoming customer chats)
  app.get('/api/whatsapp/webhook', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'khidmatul-whatsapp-verify';
    if (mode === 'subscribe' && token === expected && challenge) {
      res.status(200).send(String(challenge));
      return;
    }
    res.status(403).json({ error: 'Webhook verification failed.' });
  });

  app.post('/api/whatsapp/webhook', (req, res) => {
    try {
      const body = req.body as {
        entry?: Array<{
          changes?: Array<{
            value?: {
              contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
              messages?: Array<{
                id?: string;
                from?: string;
                timestamp?: string;
                type?: string;
                text?: { body?: string };
              }>;
            };
          }>;
        }>;
      };
      const entries = body?.entry || [];
      let added = 0;
      for (const entry of entries) {
        for (const change of entry.changes || []) {
          const val = change.value;
          const contacts = val?.contacts || [];
          for (const msg of val?.messages || []) {
            const fromPhone = normalizeWaPhone(msg.from);
            const textBody = msg.text?.body?.trim() || (msg.type ? `[${msg.type} message]` : '');
            if (!fromPhone || !textBody) continue;
            if (msg.id && whatsappChatMessages.some((m) => m.waMessageId === msg.id)) continue;
            const matchedContact = contacts.find((c) => normalizeWaPhone(c.wa_id) === fromPhone);
              whatsappChatMessages.push({
                id: `wa-wh-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
                phone: fromPhone,
                direction: 'inbound',
                senderName: matchedContact?.profile?.name || `+${fromPhone}`,
                text: textBody,
                timestamp: msg.timestamp
                  ? new Date(Number(msg.timestamp) * 1000).toISOString()
                  : new Date().toISOString(),
                mode: 'webhook',
                waMessageId: msg.id,
              });
              added++;
              void processIncomingMessageForChatOrder({
                chatId: fromPhone,
                jid: `${fromPhone}@s.whatsapp.net`,
                phone: fromPhone,
                senderName: matchedContact?.profile?.name || `+${fromPhone}`,
                text: textBody,
                allowBotReply: false,
              });
            }
          }
        }
        if (added > 0) savePersistedWaStore();
        res.status(200).json({ received: true, added });
    } catch {
      res.status(200).json({ received: true, added: 0 });
    }
  });

  app.post('/api/whatsapp/verify-face-session', requireAdmin, rateLimit(20, 60_000), (req: AuthedRequest, res) => {
    try {
      const { faceCaptureHash, method } = req.body as {
        faceCaptureHash?: string;
        method?: 'camera_face' | 'device_passkey';
      };
      if (!faceCaptureHash || typeof faceCaptureHash !== 'string' || faceCaptureHash.trim().length < 8) {
        res.status(400).json({ error: 'Valid facial verification signature is required.' });
        return;
      }
      const verifiedAt = new Date().toISOString();
      const adminEmail = req.user?.email || 'Admin';
      const payloadStr = `${adminEmail}|${method || 'camera_face'}|${faceCaptureHash.slice(0, 64)}|${verifiedAt}`;
      const sig = crypto.createHmac('sha256', PAYMENT_SIGNING_SECRET).update(payloadStr).digest('hex');
      res.json({
        verified: true,
        adminEmail,
        method: method || 'camera_face',
        verifiedAt,
        faceVerifiedToken: `KU-FACE-${sig.slice(0, 28)}`,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Face verification check failed.' });
    }
  });

  app.post('/api/whatsapp/dispatch-order', rateLimit(30, 60_000), async (req, res) => {
    try {
      const {
        order,
        adminWhatsappNumber,
        phoneNumberId,
        sendToAdmin = true,
        sendToCustomer = true,
        storeName = 'Khidmatul Ummah Shop',
      } = req.body as {
        order?: {
          orderCode?: string;
          customerName?: string;
          phone?: string;
          altPhone?: string;
          email?: string;
          address?: string;
          village?: string;
          union?: string;
          upazila?: string;
          district?: string;
          deliveryZone?: string;
          instructions?: string;
          items?: Array<{
            productName: string;
            weight: string;
            quantity: number;
            price: number;
          }>;
          subtotal?: number;
          discount?: number;
          couponCode?: string;
          deliveryCharge?: number;
          total?: number;
          paymentMethod?: string;
          paymentStatus?: string;
          paymentTxId?: string;
          status?: string;
          courierName?: string;
          consignmentId?: string;
        };
        adminWhatsappNumber?: string;
        phoneNumberId?: string;
        sendToAdmin?: boolean;
        sendToCustomer?: boolean;
        storeName?: string;
      };

      if (!order?.orderCode || !order?.customerName || !order?.phone) {
        res.status(400).json({ error: 'Order code, customer name, and mobile number are required.' });
        return;
      }

      const appOrigin = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const itemsText = (order.items || [])
        .map(
          (i, idx) =>
            `${idx + 1}. ${i.productName} (${i.weight}) × ${i.quantity} = ৳${(
              Number(i.price || 0) * Number(i.quantity || 1)
            ).toLocaleString()}`
        )
        .join('\n');

      const addrParts = [order.address, order.village, order.union, order.upazila, order.district]
        .map((p) => (p || '').trim())
        .filter(Boolean);

      const formattedMessage = [
        `*${storeName} — Order Receipt*`,
        `Order ID: *#${order.orderCode}*`,
        `Status: *${order.status || 'Order Placed'}*`,
        ``,
        `*Customer Details:*`,
        `Name: ${order.customerName}`,
        `Mobile: ${order.phone}${order.altPhone ? ` (Alt: ${order.altPhone})` : ''}`,
        order.email ? `Email: ${order.email}` : '',
        `Address: ${addrParts.join(', ')}`,
        order.deliveryZone ? `Delivery Zone: ${order.deliveryZone}` : '',
        order.instructions ? `Note: ${order.instructions}` : '',
        ``,
        `*Items Ordered:*`,
        itemsText,
        ``,
        `*Billing Summary:*`,
        `Subtotal: ৳${Number(order.subtotal || 0).toLocaleString()}`,
        Number(order.discount || 0) > 0
          ? `Discount${order.couponCode ? ` (${order.couponCode})` : ''}: -৳${Number(order.discount).toLocaleString()}`
          : '',
        `Delivery: ${Number(order.deliveryCharge || 0) === 0 ? 'FREE' : `৳${Number(order.deliveryCharge).toLocaleString()}`}`,
        `*Grand Total: ৳${Number(order.total || 0).toLocaleString()}*`,
        `Payment: ${String(order.paymentMethod || 'cod').toUpperCase()} (${order.paymentStatus || 'cod_pending'})${
          order.paymentTxId ? ` · TxID: ${order.paymentTxId}` : ''
        }`,
        order.consignmentId ? `Courier: ${order.courierName || 'Assigned'} · CN: ${order.consignmentId}` : '',
        ``,
        `Track Live Order: ${appOrigin}/?track=${encodeURIComponent(order.orderCode)}`,
      ]
        .filter(Boolean)
        .join('\n');

      const normalizedCustomer = normalizeWaPhone(order.phone);
      const normalizedAdmin = normalizeWaPhone(adminWhatsappNumber);
      const customerWaUrl = normalizedCustomer
        ? `https://wa.me/${normalizedCustomer}?text=${encodeURIComponent(formattedMessage)}`
        : '';
      const adminWaUrl = normalizedAdmin
        ? `https://wa.me/${normalizedAdmin}?text=${encodeURIComponent(formattedMessage)}`
        : '';

      const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
      const resolvedPhoneId = (phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
      let sentToCustomer = false;
      let sentToAdmin = false;
      let sentViaLiveBaileys = false;
      let cloudApiError = '';

      if (liveSocketState.status === 'open' && baileysSock) {
        if (sendToCustomer && normalizedCustomer) {
          const r = await sendViaLiveBaileys(normalizedCustomer, formattedMessage);
          sentToCustomer = r.sent;
          if (r.sent) sentViaLiveBaileys = true;
        }
        if (sendToAdmin && normalizedAdmin) {
          const r = await sendViaLiveBaileys(normalizedAdmin, formattedMessage);
          sentToAdmin = r.sent;
          if (r.sent) sentViaLiveBaileys = true;
        }
      }

      if (accessToken && resolvedPhoneId && (!sentToCustomer || !sentToAdmin)) {
        const sendCloudMsg = async (toPhone: string): Promise<boolean> => {
          const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(resolvedPhoneId)}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: toPhone,
              type: 'text',
              text: { preview_url: true, body: formattedMessage },
            }),
          });
          if (!resp.ok) {
            const errTxt = await resp.text();
            cloudApiError = errTxt.slice(0, 200);
            return false;
          }
          return true;
        };

        try {
          if (!sentToCustomer && sendToCustomer && normalizedCustomer) {
            sentToCustomer = await sendCloudMsg(normalizedCustomer);
          }
          if (!sentToAdmin && sendToAdmin && normalizedAdmin) {
            sentToAdmin = await sendCloudMsg(normalizedAdmin);
          }
        } catch (cloudErr) {
          cloudApiError = cloudErr instanceof Error ? cloudErr.message : 'Cloud API dispatch error';
        }
      }

      const mode: 'baileys_live' | 'cloud_api' | 'wa_me_handoff' = sentViaLiveBaileys
        ? 'baileys_live'
        : sentToCustomer || sentToAdmin
        ? 'cloud_api'
        : 'wa_me_handoff';

      const nowIso = new Date().toISOString();
      whatsappDispatchLogs.unshift({
        id: `wa-${Date.now()}`,
        orderCode: order.orderCode,
        customerName: order.customerName,
        customerPhone: normalizedCustomer,
        adminPhone: normalizedAdmin,
        mode,
        sentToCustomer,
        sentToAdmin,
        messagePreview: formattedMessage.slice(0, 260),
        timestamp: nowIso,
      });
      if (whatsappDispatchLogs.length > 80) whatsappDispatchLogs.length = 80;

      if (normalizedCustomer) {
        whatsappChatMessages.push({
          id: `wa-ord-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
          phone: normalizedCustomer,
          direction: 'outbound',
          senderName: storeName,
          text: formattedMessage,
          timestamp: nowIso,
          mode,
          orderCode: order.orderCode,
        });
      }
      savePersistedWaStore();

      res.json({
        ok: true,
        mode,
        dispatchedViaCloudApi: mode === 'cloud_api',
        sentToCustomer,
        sentToAdmin,
        cloudApiError: cloudApiError || undefined,
        formattedMessage,
        adminWaUrl,
        customerWaUrl,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'WhatsApp dispatch error.' });
    }
  });

  app.post('/api/whatsapp/send-message', requireAdmin, rateLimit(40, 60_000), async (req, res) => {
    try {
      const {
        toPhone,
        toJid,
        customerName = 'Customer',
        orderCode = 'DIRECT',
        message,
        phoneNumberId,
        quotedMessageId,
        quotedFromMe,
        quotedText,
        quotedSender,
        imageUrl,
      } = req.body as {
        toPhone?: string;
        toJid?: string;
        customerName?: string;
        orderCode?: string;
        message?: string;
        phoneNumberId?: string;
        quotedMessageId?: string;
        quotedFromMe?: boolean;
        quotedText?: string;
        quotedSender?: string;
        imageUrl?: string;
      };

      const rawPhone = normalizeWaPhone(toPhone);
      const rawJid = String(toJid || '').trim();
      const resolvedIdentity = rawJid ? resolveChatIdentity(rawJid) : null;
      const chatKey = rawPhone || resolvedIdentity?.chatId || (rawJid.includes('@') ? rawJid : '');
      const isDirectJid = !rawPhone && chatKey.includes('@');
      const normalizedPhone = chatKey;
      const cleanMessage = String(message || '').trim();
      const cleanImageUrl = typeof imageUrl === 'string' ? imageUrl.trim() : '';
      if (!normalizedPhone || (!cleanMessage && !cleanImageUrl)) {
        res.status(400).json({ error: 'Valid recipient and message or image are required.' });
        return;
      }

      const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
      const resolvedPhoneId = (phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
      let sentViaLive = false;
      let liveMessageId: string | undefined;
      let sentViaCloud = false;
      let cloudApiError = '';

      if (liveSocketState.status === 'open' && baileysSock) {
        const liveRes = await sendViaLiveBaileys(toJid || normalizedPhone, cleanMessage, {
          fallbackPhone: rawPhone || resolvedIdentity?.phone,
          quotedMessageId,
          quotedFromMe,
          quotedText,
          imageUrl: cleanImageUrl || undefined,
        });
        sentViaLive = liveRes.sent;
        liveMessageId = liveRes.waMessageId;
        if (!liveRes.sent && liveRes.error) {
          cloudApiError = liveRes.error;
        }
      }

      if (!sentViaLive && !isDirectJid && accessToken && resolvedPhoneId && cleanMessage) {
        try {
          const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(resolvedPhoneId)}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: normalizedPhone,
              type: 'text',
              text: { preview_url: true, body: cleanMessage },
            }),
          });
          if (resp.ok) {
            sentViaCloud = true;
          } else {
            const errTxt = await resp.text();
            cloudApiError = errTxt.slice(0, 200);
          }
        } catch (cloudErr) {
          cloudApiError = cloudErr instanceof Error ? cloudErr.message : 'Cloud API send failed';
        }
      }

      const mode: 'baileys_live' | 'cloud_api' | 'wa_me_handoff' = sentViaLive
        ? 'baileys_live'
        : sentViaCloud
        ? 'cloud_api'
        : 'wa_me_handoff';
      const cleanNumericPhone = isDirectJid ? '' : normalizedPhone;
      const waUrl = cleanNumericPhone
        ? `https://wa.me/${cleanNumericPhone}?text=${encodeURIComponent(cleanMessage || '[Photo]')}`
        : '';
      const webWaUrl = cleanNumericPhone
        ? `https://web.whatsapp.com/send?phone=${cleanNumericPhone}&text=${encodeURIComponent(cleanMessage || '[Photo]')}`
        : '';
      const nowIso = new Date().toISOString();

      whatsappDispatchLogs.unshift({
        id: `wa-msg-${Date.now()}`,
        orderCode,
        customerName,
        customerPhone: normalizedPhone,
        adminPhone: '',
        mode,
        sentToCustomer: sentViaLive || sentViaCloud,
        sentToAdmin: false,
        messagePreview: (cleanMessage || '[Photo]').slice(0, 260),
        timestamp: nowIso,
      });
      if (whatsappDispatchLogs.length > 80) whatsappDispatchLogs.length = 80;

      const chatItem: WhatsAppChatMessage = {
        id: `wa-out-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
        phone: normalizedPhone,
        jid: toJid || (cleanNumericPhone ? `${cleanNumericPhone}@s.whatsapp.net` : undefined),
        direction: 'outbound',
        senderName: 'Admin',
        text: cleanMessage || '[Photo]',
        timestamp: nowIso,
        mode,
        orderCode,
        waMessageId: liveMessageId,
        quotedMessageId,
        quotedText,
        quotedSender,
        mediaUrl: cleanImageUrl ? (cleanImageUrl.startsWith('data:image/') ? cleanImageUrl.slice(0, 250_000) : cleanImageUrl) : undefined,
        mediaType: cleanImageUrl ? 'image' : 'text',
        status: sentViaLive || sentViaCloud ? 'delivered' : 'sent',
      };
      whatsappChatMessages.push(chatItem);
      upsertLiveChatSummary({
        chatId: normalizedPhone,
        jid: chatItem.jid || normalizedPhone,
        phone: cleanNumericPhone,
        isGroup: normalizedPhone.endsWith('@g.us'),
        name: customerName !== 'Customer' ? customerName : undefined,
        lastMessageText: cleanMessage || '📷 Photo',
        lastTimestamp: Date.now(),
      });
      savePersistedWaStore();

      res.json({
        ok: true,
        mode,
        dispatchedViaLiveDevice: sentViaLive,
        dispatchedViaCloudApi: sentViaCloud,
        toPhone: normalizedPhone,
        waUrl,
        webWaUrl,
        chatItem,
        cloudApiError: cloudApiError || undefined,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'WhatsApp send failed.' });
    }
  });

  app.post('/api/whatsapp/mark-read', requireAdmin, async (req, res) => {
    try {
      const { chatId, jid, unread = false } = (req.body || {}) as {
        chatId?: string;
        jid?: string;
        unread?: boolean;
      };
      const cleanId = String(chatId || '').trim();
      const targetChat =
        (cleanId && whatsappLiveChatsMap.get(cleanId)) ||
        Array.from(whatsappLiveChatsMap.values()).find((c) => c.jid === jid || c.phone === cleanId);
      if (targetChat) {
        targetChat.unreadCount = unread ? Math.max(1, targetChat.unreadCount || 1) : 0;
        savePersistedWaStore();
      }
      if (!unread && baileysSock && liveSocketState.status === 'open') {
        const targetJid = String(jid || targetChat?.jid || (cleanId && !cleanId.includes('@') ? `${cleanId}@s.whatsapp.net` : cleanId)).trim();
        if (targetJid) {
          const recentInboundKeys = whatsappChatMessages
            .filter(
              (m) =>
                m.direction === 'inbound' &&
                m.waMessageId &&
                (m.phone === cleanId || m.jid === targetJid)
            )
            .slice(-5)
            .map((m) => ({
              remoteJid: m.jid || targetJid,
              id: m.waMessageId!,
              fromMe: false,
            }));
          if (recentInboundKeys.length > 0) {
            await baileysSock.readMessages(recentInboundKeys).catch(() => undefined);
          }
        }
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Mark read failed.' });
    }
  });

  app.post('/api/whatsapp/react', requireAdmin, async (req, res) => {
    try {
      const { messageId, waMessageId, jid, phone, emoji = '', direction } = (req.body || {}) as {
        messageId?: string;
        waMessageId?: string;
        jid?: string;
        phone?: string;
        emoji?: string;
        direction?: 'inbound' | 'outbound';
      };
      const target = whatsappChatMessages.find(
        (m) => (messageId && m.id === messageId) || (waMessageId && m.waMessageId === waMessageId)
      );
      if (!target) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      const existing = Array.isArray(target.reactions) ? [...target.reactions] : [];
      const mySame = existing.find((r) => r.fromMe && r.emoji === emoji);
      const filtered = existing.filter((r) => !r.fromMe);
      const nextEmoji = mySame || !emoji ? '' : emoji;
      if (nextEmoji) {
        filtered.push({ emoji: nextEmoji, sender: 'You', fromMe: true });
      }
      target.reactions = filtered;
      savePersistedWaStore();

      const resolvedWaId = waMessageId || target.waMessageId;
      const targetJid =
        jid ||
        target.jid ||
        (phone && !phone.includes('@') ? `${phone}@s.whatsapp.net` : target.phone);
      if (baileysSock && liveSocketState.status === 'open' && resolvedWaId && targetJid) {
        await baileysSock
          .sendMessage(targetJid, {
            react: {
              text: nextEmoji,
              key: {
                remoteJid: targetJid,
                fromMe: (direction || target.direction) === 'outbound',
                id: resolvedWaId,
              },
            },
          })
          .catch(() => undefined);
      }
      res.json({ ok: true, reactions: target.reactions });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Reaction failed.' });
    }
  });

  app.post('/api/whatsapp/typing', requireAdmin, async (req, res) => {
    try {
      const { jid, phone, isTyping = true } = (req.body || {}) as {
        jid?: string;
        phone?: string;
        isTyping?: boolean;
      };
      const targetJid =
        jid || (phone && !phone.includes('@') ? `${normalizeWaPhone(phone)}@s.whatsapp.net` : phone);
      if (baileysSock && liveSocketState.status === 'open' && targetJid) {
        await baileysSock
          .sendPresenceUpdate(isTyping ? 'composing' : 'paused', targetJid)
          .catch(() => undefined);
      }
      res.json({ ok: true });
    } catch {
      res.json({ ok: true });
    }
  });

  app.post('/api/whatsapp/star', requireAdmin, (req, res) => {
    const { messageId } = (req.body || {}) as { messageId?: string };
    const target = whatsappChatMessages.find((m) => m.id === messageId);
    if (!target) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    target.isStarred = !target.isStarred;
    savePersistedWaStore();
    res.json({ ok: true, isStarred: target.isStarred });
  });

  app.post('/api/whatsapp/delete-message', requireAdmin, async (req, res) => {
    try {
      const { messageId, forEveryone = false } = (req.body || {}) as {
        messageId?: string;
        forEveryone?: boolean;
      };
      const idx = whatsappChatMessages.findIndex((m) => m.id === messageId);
      if (idx === -1) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      const [removed] = whatsappChatMessages.splice(idx, 1);
      if (
        forEveryone &&
        removed?.direction === 'outbound' &&
        removed.waMessageId &&
        baileysSock &&
        liveSocketState.status === 'open'
      ) {
        const targetJid =
          removed.jid || (!removed.phone.includes('@') ? `${removed.phone}@s.whatsapp.net` : removed.phone);
        if (targetJid) {
          await baileysSock
            .sendMessage(targetJid, {
              delete: { remoteJid: targetJid, fromMe: true, id: removed.waMessageId },
            })
            .catch(() => undefined);
        }
      }
      savePersistedWaStore();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Delete failed.' });
    }
  });

  app.post('/api/whatsapp/auto-check-reply', requireAdmin, rateLimit(40, 60_000), async (req, res) => {
    try {
      const { chatId, jid, phone, senderName, messageText } = (req.body || {}) as {
        chatId?: string;
        jid?: string;
        phone?: string;
        senderName?: string;
        messageText?: string;
      };
      const cleanPhone = normalizeWaPhone(phone || chatId);
      const resolvedId = cleanPhone || String(chatId || jid || '').trim();
      const cleanText = String(messageText || '').trim();
      if (!resolvedId || !cleanText) {
        res.status(400).json({ error: 'Chat recipient and message text are required.' });
        return;
      }
      const prevBotState = chatOrderBotEnabled;
      chatOrderBotEnabled = true;
      const result = await processIncomingMessageForChatOrder({
        chatId: resolvedId,
        jid: String(jid || (cleanPhone ? `${cleanPhone}@s.whatsapp.net` : resolvedId)),
        phone: cleanPhone,
        senderName: String(senderName || 'Customer'),
        text: cleanText,
        allowBotReply: true,
        bypassDedup: true,
      });
      chatOrderBotEnabled = prevBotState;
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Auto-check failed.' });
    }
  });

  app.post('/api/whatsapp/catalog-sync', requireAdmin, (req, res) => {
    const host = req.get('host');
    if (host && !process.env.APP_URL) {
      const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
      lastKnownPublicOrigin = `${proto}://${host}`;
    }
    try {
      const { products, deliveryZones, coupons, freeDeliveryThreshold, storeName } = req.body as {
        products?: CatalogProductLite[];
        deliveryZones?: DeliveryZoneLite[];
        coupons?: CouponLite[];
        freeDeliveryThreshold?: number;
        storeName?: string;
      };
      if (Array.isArray(products) && products.length > 0) {
        waCatalogProducts = products.slice(0, 100).map((p) => ({
          id: p.id,
          name: p.name,
          bengaliName: p.bengaliName || '',
          categoryName: p.categoryName || '',
          active: p.active !== false && p.published !== false,
          published: p.published !== false,
          isCombo: Boolean(p.isCombo),
          tags: Array.isArray(p.tags) ? p.tags.slice(0, 20) : [],
          images: Array.isArray(p.images) ? p.images.slice(0, 1) : [],
          variants: Array.isArray(p.variants)
            ? p.variants.map((v) => ({
                id: v.id,
                weight: v.weight,
                regularPrice: Number(v.regularPrice || v.salePrice || 0),
                salePrice: Number(v.salePrice || 0),
                sku: v.sku || '',
                stock: Number(v.stock || 0),
              }))
            : [],
        }));
        waCatalogSyncedFromWebsite = true;
      }
      if (Array.isArray(deliveryZones) && deliveryZones.length > 0) {
        waDeliveryZones = deliveryZones.slice(0, 20);
      }
      if (Array.isArray(coupons)) {
        waCoupons = coupons.slice(0, 40);
      }
      if (typeof freeDeliveryThreshold === 'number' && freeDeliveryThreshold >= 0) {
        waFreeDeliveryThreshold = freeDeliveryThreshold;
      }
      if (typeof storeName === 'string' && storeName.trim()) {
        waStoreName = storeName.trim().slice(0, 100);
      }
      savePersistedWaStore();
      res.json({
        ok: true,
        catalogCount: waCatalogProducts.length,
        chatOrderBotEnabled,
        autoConfirmCompleteChatOrders,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Catalog sync failed.' });
    }
  });

  app.get('/api/whatsapp/chat-orders', requireAdmin, (_req, res) => {
    res.json({
      chatOrders: whatsappChatOrders.slice(0, 100),
      chatOrderBotEnabled,
      autoConfirmCompleteChatOrders,
      catalogCount: waCatalogProducts.length,
    });
  });

  app.post('/api/whatsapp/chat-orders/:id/resolve', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    const { status = 'converted', convertedOrderCode } = (req.body || {}) as {
      status?: 'converted' | 'dismissed' | 'ready_for_website';
      convertedOrderCode?: string;
    };
    const draft = whatsappChatOrders.find((d) => d.id === id);
    if (!draft) {
      res.status(404).json({ error: 'Chat order request not found.' });
      return;
    }
    draft.status =
      status === 'dismissed'
        ? 'dismissed'
        : status === 'ready_for_website'
          ? 'ready_for_website'
          : 'converted';
    if (convertedOrderCode) {
      draft.convertedOrderCode = String(convertedOrderCode).slice(0, 40);
    }
    savePersistedWaStore();
    res.json({ ok: true, draft });
  });

  app.post('/api/whatsapp/chat-order-settings', requireAdmin, (req, res) => {
    const {
      chatOrderBotEnabled: nextEnabled,
      autoConfirmCompleteChatOrders: nextAutoConfirm,
    } = (req.body || {}) as {
      chatOrderBotEnabled?: boolean;
      autoConfirmCompleteChatOrders?: boolean;
    };
    if (typeof nextEnabled === 'boolean') {
      chatOrderBotEnabled = nextEnabled;
    }
    if (typeof nextAutoConfirm === 'boolean') {
      autoConfirmCompleteChatOrders = nextAutoConfirm;
    }
    savePersistedWaStore();
    res.json({ ok: true, chatOrderBotEnabled, autoConfirmCompleteChatOrders });
  });

  const httpServer = http.createServer(app);

  // Vite / Static Frontend Serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Khidmatul Ummah Shop server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
