import {startDeviceEnrollment,finishDeviceEnrollment,startDeviceLogin,finishDeviceLogin} from './server/deviceAuth.ts';
import {authorizeSearchProof} from './server/searchDeviceProof.ts';
﻿import {createExperienceRouter} from './server/experience.ts';
import {cleanServiceDetails,isMaintenance,serviceSearchText} from './shared/maintenance.ts';
import {createNotificationService} from './server/notifications.ts';
import {rememberAdminDevice,restoreAdminDevice,revokeAdminDevice,revokeAllAdminDevices,rememberedDeviceLifetime} from './server/adminDevices';
import {isBareAdminSearchPin,isReservedSearchText} from './shared/privateSearchEntry.ts';
import {listingPriceIQD,priceForStorage,priceUnitForStorage} from './shared/listingPrice.ts';
import {validateUploadedVideo} from './server/videoInspector.ts';
import {createRateLimit, securityHeaders, normalizeUploadedImage} from './server/security.ts';
import {adminOverview} from './server/adminOverview.ts';
import {editAdminListing} from './server/adminListingEditor.ts';
import { asyncRoute } from './server/routes.ts';
import { uploadMedia, downloadMedia, uploadCallback, MediaStorageUnavailable } from './server/media.ts';
import 'dotenv/config';
import { storage } from './server/storage.ts';
import crypto from 'crypto';
import express from 'express';
import compression from 'compression';
import {imageVariant,cachedImageVariant} from './server/imageVariants.ts';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
import { db, generateOwnerCode, generateToken, hashPassword, initDatabase, sha256, verifyPassword, verifyPasswordAsync, } from './server/db.ts';
import { invalidateSearchMetadata, getSmartSuggestions, normalizeArabicText, runSmartSearch, } from './server/smartSearch.ts';
await initDatabase();
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(compression());
app.use(securityHeaders);
const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production' || process.argv.includes('--production');
const UPLOADS_ROOT = storage.uploadsDir;
const IMAGES_DIR = path.join(UPLOADS_ROOT, 'images');
const VIDEOS_DIR = path.join(UPLOADS_ROOT, 'videos');
fs.mkdirSync(IMAGES_DIR, { recursive: true, mode: 0o750 });
fs.mkdirSync(VIDEOS_DIR, { recursive: true, mode: 0o750 });
const ADMIN_COOKIE_NAME = 'darajati_admin_sid';
const ADMIN_DEVICE_COOKIE_NAME='darajati_admin_device';
const OWNER_COOKIE_NAME = 'darajati_owner_sid';
const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes inactivity
const MAX_SESSION_MS = 8 * 60 * 60 * 1000; // 8 hours absolute maximum
// Security headers on all responses
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    if (req.path.startsWith('/api/')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        res.setHeader('Pragma', 'no-cache');
    }
    next();
});
// Keep the former public URL canonical while leaving the Railway alias's API
// and health endpoints available to existing clients and platform probes.
app.use((req, res, next) => {
    if (
        req.hostname.toLowerCase() === 'darajati-production.up.railway.app' &&
        ['GET', 'HEAD'].includes(req.method) &&
        req.get('accept')?.includes('text/html') &&
        !req.path.startsWith('/api/')
    ) {
        res.redirect(308, `https://darajati.up.railway.app${req.originalUrl}`);
        return;
    }
    next();
});
// Explicit allowlist; never combine credentials with a wildcard origin.
app.use((req, res, next) => {
    const allowed = new Set(['https://alimohzk31-cyber.github.io', process.env.APP_URL, ...(process.env.CORS_ORIGINS || '').split(',')].filter(Boolean).map(s => {
        try {
            const value=s.trim();return /^(capacitor|ionic):\/\//.test(value)?value:new URL(value).origin;
        }
        catch {
            return '';
        }
    }));
    const origin = req.headers.origin;
    if (origin && allowed.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Expose-Headers', 'X-Darajati-Live,X-Darajati-Media-Scope');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,X-Requested-With,X-CSRF-Token,X-Owner-Token,X-Owner-Code,X-Background-Poll');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    }
    if (req.method === 'OPTIONS') {
        res.sendStatus(origin && allowed.has(origin) ? 204 : 403);
        return;
    }
    next();
});
app.use('/api', createRateLimit(1200, 60000));
app.post('/api/listings', createRateLimit(12, 60 * 60 * 1000));
app.post('/api/reports', createRateLimit(12, 60 * 60 * 1000));
app.post('/api/analytics/visit', createRateLimit(30, 60000));
app.post('/api/admin/verify-pin', createRateLimit(10, 15 * 60 * 1000));
app.post('/api/admin/search-entry', createRateLimit(20, 60000));
app.post('/api/admin/settings/pin', createRateLimit(5, 15 * 60 * 1000));
app.use('/uploads', createRateLimit(600,60000));
app.use('/src/assets/images', createRateLimit(600,60000));
app.use(express.json({ limit: '2mb' }));
// These assets were created only for local/demo previews. Keep the files and
// any historical storage objects intact, but never expose them from production.
const previewOnlyPublicAssets = new Set([
    'hero_red_sportbike_1795186795990.jpg',
    'hero_urban_commute_1795186796549.jpg',
    'reference_hero_bikes.webp',
    'sample_honda_red_1795186796623.jpg',
]);
app.get('/src/assets/images/:filename', asyncRoute(async (req, res) => {
    if (!/^[a-zA-Z0-9_.-]+$/.test(req.params.filename)) {
        res.sendStatus(400);
        return;
    }
    if (previewOnlyPublicAssets.has(req.params.filename)) {
        res.sendStatus(404);
        return;
    }
    const localAsset = path.join(__dirname, IS_PRODUCTION ? '../dist/src/assets/images' : 'src/assets/images', req.params.filename);
    const bytes = fs.existsSync(localAsset) ? await fs.promises.readFile(localAsset) : await downloadMedia('src/assets/images/' + req.params.filename);
    if (!bytes) {
        res.sendStatus(404);
        return;
    }
    res.setHeader('X-Darajati-Media-Scope', 'public');
    res.setHeader('Cache-Control', 'public,max-age=3600');
    const width = Number(req.query.w);
    if ([160,480,960].includes(width)) { res.type('webp');res.send(await imageVariant('src/'+req.params.filename,bytes,width)); }
    else { res.type(path.extname(req.params.filename));res.send(bytes); }
}));
// ================= SECURITY HELPERS =================
function getClientIp(req: Request): string {
    const raw = String(req.ip || req.socket.remoteAddress || 'unknown').trim();
    return raw.slice(0, 80);
}
function isHttpsRequest(req: Request): boolean {
    const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    return req.secure || xfProto === 'https' || process.env.NODE_ENV === 'production';
}
function parseCookies(req: Request): Record<string, string> {
    const header = req.headers.cookie;
    const out: Record<string, string> = {};
    if (!header)
        return out;
    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx <= 0)
            continue;
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        try {
            out[key] = decodeURIComponent(val);
        }
        catch {
            out[key] = val;
        }
    }
    return out;
}
function setCookie(req: Request, res: Response, name: string, value: string, maxAgeSeconds: number): void {
    const secure = isHttpsRequest(req);
    const parts = [
        `${name}=${encodeURIComponent(value)}`,
        'Path=/',
        'HttpOnly',
        `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
        name===ADMIN_DEVICE_COOKIE_NAME?'SameSite=Strict':secure ? 'SameSite=None' : 'SameSite=Lax',
    ];
    if (secure)
        parts.push('Secure');
    res.append('Set-Cookie', parts.join('; '));
}
function clearCookie(req: Request, res: Response, name: string): void {
    const secure = isHttpsRequest(req);
    const parts = [
        `${name}=`,
        'Path=/',
        'HttpOnly',
        'Max-Age=0',
        'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
        name===ADMIN_DEVICE_COOKIE_NAME?'SameSite=Strict':secure ? 'SameSite=None' : 'SameSite=Lax',
    ];
    if (secure)
        parts.push('Secure');
    res.append('Set-Cookie', parts.join('; '));
}
function verifySameOrigin(req:Request):boolean {
 const requestOrigin=`${req.protocol}://${req.get('host')}`;
 const allowed=new Set([requestOrigin,'https://alimohzk31-cyber.github.io',process.env.APP_URL,...(process.env.CORS_ORIGINS||'').split(',')].filter(Boolean).map(s=>{try{const value=s.trim();return /^(capacitor|ionic):\/\//.test(value)?value:new URL(value).origin;}catch{return '';}}));
 const raw=req.headers.origin||req.headers.referer;
 if(raw){try{return allowed.has(/^(capacitor|ionic):\/\//.test(String(raw))?String(raw):new URL(String(raw)).origin);}catch{return false;}}
 return req.headers['x-requested-with']==='Darajati-Client';
}
function safeEqualStrings(a: string, b: string): boolean {
    if (!a || !b)
        return false;
    const ba = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    if (ba.length !== bb.length)
        return false;
    return crypto.timingSafeEqual(ba, bb);
}
async function logAudit(eventType: string, actor: string, ipAddress: string, targetType = '', targetId = '', details = ''): Promise<void> {
    try {
        await db.prepare(`INSERT INTO admin_audit_logs (event_type, actor, ip_address, target_type, target_id, details) VALUES (?, ?, ?, ?, ?, ?)`).run(eventType.slice(0, 64), actor.slice(0, 64), ipAddress.slice(0, 80), targetType.slice(0, 64), String(targetId).slice(0, 64), details.slice(0, 300));
    }
    catch {
        // Do not crash request flow on audit insert failure
    }
}
function normalizeDigitsServer(input: string): string {
    const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
    const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
    let out = String(input || '').trim();
    for (let i = 0; i < 10; i++) {
        out = out.replaceAll(arabicDigits[i], String(i)).replaceAll(persianDigits[i], String(i));
    }
    return out;
}
function sanitizeMediaUrl(url: unknown, allowedKind: 'image' | 'video' | 'any'): string | null {
    if (typeof url !== 'string')
        return null;
    const trimmed = url.trim();
    if (!trimmed || trimmed.length > 500)
        return null;
    if (/^(javascript|data|vbscript|file):/i.test(trimmed))
        return null;
    if (allowedKind === 'image') {
        if (/^\/uploads\/images\/[a-zA-Z0-9_.-]+$/.test(trimmed))
            return trimmed;
        if (/^\/src\/assets\/images\/[a-zA-Z0-9_.-]+$/.test(trimmed))
            return trimmed;
        return null;
    }
    if (allowedKind === 'video') {
        if (/^\/uploads\/videos\/[a-zA-Z0-9_.-]+$/.test(trimmed))
            return trimmed;
        return null;
    }
    if (/^\/uploads\/(images|videos)\/[a-zA-Z0-9_.-]+$/.test(trimmed))
        return trimmed;
    if (/^\/src\/assets\/images\/[a-zA-Z0-9_.-]+$/.test(trimmed))
        return trimmed;
    return null;
}
// ================= ADMIN SESSION & CSRF =================
interface AdminSessionContext {
    username: string;
    role: string;
    csrfToken: string;
    tokenHash: string;
}
// Reuse verification only within this HTTP request, never across requests.
const requestAdminSessions = new WeakMap<Request, Map<boolean, Promise<AdminSessionContext | null>>>();
function getAdminSession(req: Request, res?: Response, options: {touchActivity?: boolean} = {}): Promise<AdminSessionContext | null> {
    let sessions = requestAdminSessions.get(req);
    if (!sessions) { sessions = new Map(); requestAdminSessions.set(req, sessions); }
    const touch = options.touchActivity !== false;
    if (sessions.has(true)) return sessions.get(true)!;
    if (sessions.has(touch)) return sessions.get(touch)!;
    const result = readAdminSession(req, res, options);
    sessions.set(touch, result);
    return result;
}
async function readAdminSession(req: Request, res?: Response, options: {
    touchActivity?: boolean;
} = {}): Promise<AdminSessionContext | null> {
    const cookies = parseCookies(req);
    const rawSid = cookies[ADMIN_COOKIE_NAME];
    if (!rawSid || rawSid.length < 32 || rawSid.length > 256)
        return null;
    const tokenHash = sha256(rawSid);
    const now = Date.now();
    const shouldTouch = options.touchActivity !== false && req.headers['x-background-poll'] !== '1';
    let session = await db
        .prepare(shouldTouch ? `UPDATE admin_sessions SET last_activity_at=? WHERE token_hash=? AND expires_at>=? AND last_activity_at>=? RETURNING token_hash,username,role,csrf_token,last_activity_at,expires_at` : `SELECT token_hash, username, role, csrf_token, last_activity_at, expires_at FROM admin_sessions WHERE token_hash=?`)
        .get(...(shouldTouch?[now,tokenHash,now,now-IDLE_TIMEOUT_MS]:[tokenHash])) as {
        token_hash: string;
        username: string;
        role: string;
        csrf_token: string;
        last_activity_at: number;
        expires_at: number;
    } | undefined;
    if(!session&&shouldTouch)session=await db.prepare('SELECT token_hash,username,role,csrf_token,last_activity_at,expires_at FROM admin_sessions WHERE token_hash=?').get(tokenHash);
    if (!session)
        return null;
    const isAbsoluteExpired = now > session.expires_at;
    const isIdleExpired = now - session.last_activity_at > IDLE_TIMEOUT_MS;
    if (isAbsoluteExpired || isIdleExpired) {
        await db.prepare(`DELETE FROM admin_sessions WHERE token_hash = ?`).run(tokenHash);
        if (res)
            clearCookie(req, res, ADMIN_COOKIE_NAME);
        await logAudit(isIdleExpired ? 'session_idle_expired' : 'session_max_expired', session.username, getClientIp(req), 'session', '', isIdleExpired ? 'انتهت الجلسة لعدم النشاط (15 دقيقة)' : 'انتهى الحد الأقصى للجلسة (8 ساعات)');
        return null;
    }
    return {
        username: session.username,
        role: session.role,
        csrfToken: session.csrf_token,
        tokenHash: session.token_hash,
    };
}
async function requireAdmin(req: Request, res: Response, next: NextFunction) {
    const session = await getAdminSession(req, res, { touchActivity: true });
    if (!session || session.role !== 'admin') {
        res.status(401).json({ error: 'تعذّر المتابعة.' });
        return;
    }
    // Enforce Origin + CSRF token on all state-changing admin requests
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method.toUpperCase())) {
        if (!verifySameOrigin(req)) {
            await logAudit('csrf_origin_blocked', session.username, getClientIp(req), 'route', req.path);
            res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
            return;
        }
        const headerCsrf = String(req.headers['x-csrf-token'] || '').trim();
        if (!safeEqualStrings(headerCsrf, session.csrfToken)) {
            await logAudit('csrf_token_invalid', session.username, getClientIp(req), 'route', req.path);
            res.status(403).json({ error: 'تعذر التحقق من رمز الحماية (CSRF). أعد تحديث الصفحة.' });
            return;
        }
    }
    (req as any).adminSession = session;
    (req as any).adminUsername = session.username;
    next();
}
function getOrCreateOwnerMediaCookie(req: Request, res: Response): string {
    const cookies = parseCookies(req);
    const existing = cookies[OWNER_COOKIE_NAME];
    if (existing && /^[a-f0-9]{32,128}$/.test(existing)) {
        return existing;
    }
    const fresh = generateToken(24);
    setCookie(req, res, OWNER_COOKIE_NAME, fresh, 7 * 24 * 60 * 60);
    return fresh;
}
function getOwnerCookieHash(req: Request): string | null {
    const cookies = parseCookies(req);
    const existing = cookies[OWNER_COOKIE_NAME];
    if (existing && /^[a-f0-9]{32,128}$/.test(existing)) {
        return sha256(existing);
    }
    return null;
}
async function verifyOwnerOrAdmin(req: Request, res: Response, listingRow: any): Promise<'admin' | 'owner' | null> {
    const adminSession = await getAdminSession(req, res, { touchActivity: true });
    if (adminSession && adminSession.role === 'admin')
        return 'admin';
    const ownerToken = String(req.headers['x-owner-token'] || '').trim();
    if (ownerToken && safeEqualStrings(sha256(ownerToken), listingRow.owner_token_hash)) {
        return 'owner';
    }
    return null;
}
// ================= FILE UPLOAD VALIDATION & PRIVATE SERVING =================
function validateMagicBytes(filePath: string, expectedKind: 'images' | 'videos'): boolean {
    let fd: number | null = null;
    try {
        fd = fs.openSync(filePath, 'r');
        const buf = Buffer.alloc(16);
        const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
        if (bytesRead < 4)
            return false;
        if (expectedKind === 'images') {
            // JPEG: FF D8 FF
            if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
                return true;
            // PNG: 89 50 4E 47 0D 0A 1A 0A
            if (bytesRead >= 8 &&
                buf[0] === 0x89 &&
                buf[1] === 0x50 &&
                buf[2] === 0x4e &&
                buf[3] === 0x47 &&
                buf[4] === 0x0d &&
                buf[5] === 0x0a &&
                buf[6] === 0x1a &&
                buf[7] === 0x0a) {
                return true;
            }
            // WebP: RIFF....WEBP
            if (bytesRead >= 12 &&
                buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
                buf.subarray(8, 12).toString('ascii') === 'WEBP') {
                return true;
            }
            return false;
        }
        else {
            // MP4 / MOV: 'ftyp' at offset 4..8
            if (bytesRead >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp')
                return true;
            // WebM / Matroska: 1A 45 DF A3
            if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3)
                return true;
            return false;
        }
    }
    catch {
        return false;
    }
    finally {
        if (fd !== null) {
            try {
                fs.closeSync(fd);
            }
            catch {
                // ignore
            }
        }
    }
}
const uploadRateLimits = new Map<string, {
    count: number;
    windowStart: number;
}>();
function checkUploadRateLimit(req: Request, res: Response): boolean {
    const key = getClientIp(req);
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    if (uploadRateLimits.size >= 10000 && !uploadRateLimits.has(key)) {res.status(429).json({error:'طلبات كثيرة.'});return false;}
    const rec = uploadRateLimits.get(key);
    if (!rec || now - rec.windowStart > windowMs) {
        uploadRateLimits.set(key, { count: 1, windowStart: now });
        return true;
    }
    if (rec.count >= 40) {
        res.status(429).json({ error: 'تم تجاوز الحد المسموح لرفع الملفات، يرجى الانتظار قليلاً.' });
        return false;
    }
    rec.count += 1;
    return true;
}
const imageStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, IMAGES_DIR),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
        const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
        cb(null, `img_${Date.now()}_${generateToken(8)}${safeExt}`);
    },
});
const videoStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, VIDEOS_DIR),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase() || '.mp4';
        const safeExt = ['.mp4', '.webm', '.mov'].includes(ext) ? ext : '.mp4';
        cb(null, `vid_${Date.now()}_${generateToken(8)}${safeExt}`);
    },
});
const uploadImages = multer({
    storage: imageStorage,
    limits: { fileSize: 8 * 1024 * 1024, files: 5 },
    fileFilter: (_req, file, cb) => {
        if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
            cb(null, true);
        }
        else {
            cb(new Error('صيغة الصورة غير مدعومة. الصيغ المدعومة: JPG, PNG, WebP'));
        }
    },
});
const uploadVideo = multer({
    storage: videoStorage,
    limits: { fileSize: 35 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
        if (['video/mp4', 'video/webm', 'video/quicktime'].includes(file.mimetype)) {
            cb(null, true);
        }
        else {
            cb(new Error('صيغة الفيديو غير مدعومة. الصيغ المدعومة: MP4, WebM, MOV'));
        }
    },
});
const MIME_BY_EXT: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
};
// Authorized media file handler (blocks public access to pending/rejected/unattached media!)
app.get('/uploads/:kind/:filename', asyncRoute(async (req, res) => {
    const kind = req.params.kind;
    const filename = req.params.filename;
    if ((kind !== 'images' && kind !== 'videos') || !/^[a-zA-Z0-9_.-]+$/.test(filename)) {
        res.status(400).json({ error: 'مسار الملف غير صالح.' });
        return;
    }
    const baseDir = kind === 'images' ? IMAGES_DIR : VIDEOS_DIR;
    const resolved = path.resolve(baseDir, filename);
    if (!resolved.startsWith(baseDir + path.sep)) {
        res.status(403).json({ error: 'الوصول مرفوض.' });
        return;
    }
    const relUrl = `/uploads/${kind}/${filename}`;
    // Check if file is referenced publicly by an active slider or category
    // A media record has one owner association, but the same image can be
    // referenced by more than one listing. Public access follows exact current
    // published references, independently of that association.
    const publicSliderOrCat = await db.prepare(`SELECT 1 WHERE EXISTS (SELECT 1 FROM sliders WHERE image_url = ? AND is_active = 1) OR EXISTS (SELECT 1 FROM categories WHERE image_url = ?) OR EXISTS (SELECT 1 FROM listings l WHERE l.status IN ('approved','sold') AND (l.images_json::jsonb @> jsonb_build_array(jsonb_build_object('url',?::text)) OR l.video_url=?))`).get(relUrl,relUrl,relUrl,relUrl);
    const publishedExperience = !publicSliderOrCat && kind === 'images' && await db.prepare(
        "SELECT 1 FROM admin_settings WHERE key='experience_content_v1' AND value::jsonb @> jsonb_build_object('entries',jsonb_build_array(jsonb_build_object('status','approved','images',jsonb_build_array(?::text))))"
    ).get(relUrl);
    let isPubliclyPublished = Boolean(publicSliderOrCat || publishedExperience);
    let authorized = isPubliclyPublished;
    if (!authorized) {
        const asset = await db
            .prepare(`SELECT m.listing_id, m.upload_token_hash, l.status, l.owner_token_hash
         FROM media_assets m
         LEFT JOIN listings l ON l.id = m.listing_id
         WHERE m.filename = ? AND m.kind = ?`)
            .get(filename, kind) as {
            listing_id: number | null;
            upload_token_hash: string;
            status: string | null;
            owner_token_hash: string | null;
        } | undefined;
        if (!authorized) {
            // Allow ONLY Admin session OR verified owner cookie / owner token
            const adminSession = await getAdminSession(req, res, { touchActivity: false });
            if (adminSession && adminSession.role === 'admin') {
                authorized = true;
            }
            else {
                const ownerCookieHash = getOwnerCookieHash(req);
                if (ownerCookieHash) {
                    if (asset?.upload_token_hash && safeEqualStrings(ownerCookieHash, asset.upload_token_hash)) {
                        authorized = true;
                    }
                    else if (asset?.listing_id) {
                        const grant = await db
                            .prepare(`SELECT 1 FROM owner_media_grants WHERE token_hash = ? AND listing_id = ?`)
                            .get(ownerCookieHash, asset.listing_id);
                        if (grant)
                            authorized = true;
                    }
                }
                if (!authorized && asset?.owner_token_hash) {
                    const headerOwnerToken = String(req.headers['x-owner-token'] || '').trim();
                    if (headerOwnerToken && safeEqualStrings(sha256(headerOwnerToken), asset.owner_token_hash)) {
                        authorized = true;
                    }
                }
            }
        }
    }
    if (!authorized) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        res.status(403).json({ error: 'غير مصرح بعرض هذا الملف حالياً.' });
        return;
    }
    const ext = path.extname(filename).toLowerCase();
    const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    if (isPubliclyPublished) {
        res.setHeader('X-Darajati-Media-Scope', 'public');
        // A listing can move from private review to public approval while retaining
        // the same image URL. Revalidate media on each visit so browser/PWA caches
        // cannot keep a stale pre-approval response.
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    }
    else {
        res.setHeader('X-Darajati-Media-Scope', 'private');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    }
    const width=Number(req.query.w);
    // Authorization above is always checked, even when derived bytes are warm.
    const variant=kind==='images'&&[160,480,960].includes(width)?cachedImageVariant(relUrl,width):undefined;
    if(variant){res.type('webp');res.send(variant);return;}
    const bytes = await downloadMedia(`uploads/${kind}/${filename}`);
    if (!bytes) {
        res.status(404).json({ error: 'الملف غير موجود.' });
        return;
    }
    if(kind==='images' && [160,480,960].includes(width)) {
        res.type('webp');res.send(await imageVariant(relUrl,bytes,width));return;
    }
    // Support browser seeking without transferring a whole video for each range.
    const range=req.headers.range;
    if(kind==='videos') {
        res.setHeader('Accept-Ranges','bytes');
        if(range){const match=/^bytes=(\d*)-(\d*)$/.exec(range);let start=0,end=bytes.length-1;
            if(match){if(!match[1])start=Math.max(0,bytes.length-Number(match[2]));else {start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]));}}
            if(!match||start>end||start>=bytes.length){res.status(416).setHeader('Content-Range',`bytes */${bytes.length}`);res.end();return;}
            res.status(206).setHeader('Content-Range',`bytes ${start}-${end}/${bytes.length}`);res.send(bytes.subarray(start,end+1));return;
        }
    }
    res.send(bytes);
}));
// Helper to normalize listing row
function formatListingRow(row: any) {
    let images = [];
    try {
        images = JSON.parse(row.images_json || '[]');
    }
    catch {
        images = [];
    }
    return {
        ...(row.edit_version ? {edit_version: row.edit_version} : {}),
        id: row.id,
        title: row.title,
        brand: row.brand || '',
        category_id: row.category_id,
        category_name: row.category_name,
        category_slug: row.category_slug,
        is_parts_or_accessories: Boolean(row.is_parts_or_accessories),
        governorate: row.governorate,
        area: row.area || '',
        model_year: row.model_year ?? null,
        engine_cc: row.engine_cc ?? null,
        motor_watts: row.motor_watts ?? null,
        condition: row.condition,
        price_iqd: listingPriceIQD(row),
        price_unit: 'iqd',
        negotiable: Boolean(row.negotiable),
        phone: row.phone,
        description: row.description,
        service_details: row.service_details || null,
        keywords: [row.keywords || '', serviceSearchText(row.service_details)].filter(Boolean).join(' '),
        images,
        video_url: row.video_url || null,
        status: row.status,
        is_demo: Boolean(row.is_demo),
        created_at: row.created_at,
        updated_at: row.updated_at,
        published_at: row.published_at || null,
    };
}
function normalizePhoneServer(input: string): string {
    let out = normalizeDigitsServer(String(input || '')).trim();
    out = out.replace(/[\s\-()]/g, '');
    if (out.startsWith('+964'))
        out = '0' + out.slice(4);
    else if (out.startsWith('00964'))
        out = '0' + out.slice(5);
    else if (out.startsWith('964') && out.length >= 13)
        out = '0' + out.slice(3);
    return out;
}
// Upload endpoints (with rate limit, magic-byte inspection, restrictive permissions & private asset tracking)
const handleImageUpload: express.RequestHandler = (req, res) => {
    if (!verifySameOrigin(req)) {
        res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
        return;
    }
    if (!checkUploadRateLimit(req, res))
        return;
    uploadImages.array('images', 3)(req, res, uploadCallback(async (err: any) => {
        if (err) {
            res.status(400).json({ error: 'تعذر رفع الصور، تأكد من الصيغة والحجم.' });
            return;
        }
        const files = (req.files as Express.Multer.File[]) || [];
        if (files.length === 0) {
            res.status(400).json({ error: 'لم يتم إرفاق أي صورة.' });
            return;
        }
        // Validate binary magic bytes for every file
        const invalidFiles: Express.Multer.File[] = [];
        for (const f of files) {
            if (!validateMagicBytes(f.path, 'images') || !await normalizeUploadedImage(f)) {
                invalidFiles.push(f);
            }
            else {
                try {
                    fs.chmodSync(f.path, 0o640);
                }
                catch {
                    // ignore
                }
            }
        }
        if (invalidFiles.length > 0) {
            for (const f of files) {
                try {
                    fs.unlinkSync(f.path);
                }
                catch {
                    // ignore
                }
            }
            res.status(400).json({ error: 'تم رفض الملف: محتوى الصورة غير صالح أو تالف.' });
            return;
        }
        // All tasks settle before replying; three is the bounded concurrency limit.
        const uploads = await Promise.allSettled(files.map(file => uploadMedia(file, 'images')));
        if (uploads.some(result => result.status === 'rejected')) throw new Error('Permanent media upload failed');
        const ownerSid = getOrCreateOwnerMediaCookie(req, res);
        const ownerHash = sha256(ownerSid);
        await db.prepare(`INSERT INTO media_assets (filename, kind, upload_token_hash, listing_id)
            SELECT unnest(?::text[]), 'images', ?, NULL`).run(files.map(f => f.filename), ownerHash);
        res.json({
            urls: files.map((f) => `/uploads/images/${f.filename}`),
        });
    }, res));
};
app.post('/api/upload/images',handleImageUpload);
app.post('/api/admin/upload/images',asyncRoute(requireAdmin),handleImageUpload);
const handleVideoUpload: express.RequestHandler = (req, res) => {
    if (!verifySameOrigin(req)) {
        res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
        return;
    }
    if (!checkUploadRateLimit(req, res))
        return;
    uploadVideo.single('video')(req, res, uploadCallback(async (err: any) => {
        if (err) {
            res.status(400).json({
                error: err.code === 'LIMIT_FILE_SIZE'
                    ? 'حجم الفيديو يتجاوز الحد المسموح (35 ميجابايت).'
                    : 'تعذر رفع الفيديو، تأكد من الصيغة والحجم.',
            });
            return;
        }
        const file = req.file;
        if (!file) {
            res.status(400).json({ error: 'لم يتم إرفاق أي ملف فيديو.' });
            return;
        }
        if (!validateMagicBytes(file.path, 'videos') || !await validateUploadedVideo(file)) {
            try {
                fs.unlinkSync(file.path);
            }
            catch {
                // ignore
            }
            res.status(400).json({ error: 'تم رفض الملف: محتوى الفيديو غير صالح أو غير مدعوم.' });
            return;
        }
        try {
            fs.chmodSync(file.path, 0o640);
        }
        catch {
            // ignore
        }
        await uploadMedia(file, 'videos');
        const ownerSid = getOrCreateOwnerMediaCookie(req, res);
        await db.prepare(`INSERT OR REPLACE INTO media_assets (filename, kind, upload_token_hash, listing_id) VALUES (?, 'videos', ?, NULL)`).run(file.filename, sha256(ownerSid));
        res.json({ url: `/uploads/videos/${file.filename}` });
    }, res));
};
app.post('/api/upload/video',handleVideoUpload);
app.post('/api/admin/upload/video',asyncRoute(requireAdmin),handleVideoUpload);
// Live Connectivity Health Check (uncached)
app.get('/api/offline/status', asyncRoute(async (req, res) => { res.setHeader('Cache-Control', 'no-store'); const ids = String(req.query.ids || '').split(',').map(Number).filter(n => Number.isSafeInteger(n) && n > 0).slice(0, 150); if (!ids.length) {
    res.json({ ids: [] });
    return;
} const rows = await db.prepare(`SELECT id FROM listings WHERE status IN ('approved','sold') AND id IN (${ids.map(() => '?').join(',')})`).all(...ids); res.json({ ids: rows.map(r => r.id) }); }));
app.get('/api/health', asyncRoute(async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Darajati-Live', '1');
    await db.prepare('SELECT 1').get();
    res.json({ ok: true, ts: Date.now() });
}));
// Public Categories
app.get('/api/categories', asyncRoute(async (_req, res) => {
    const rows = await db
        .prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM listings l WHERE l.category_id = c.id AND l.status IN ('approved', 'sold') AND l.is_demo = 0) as listings_count
      FROM categories c
      ORDER BY c.sort_order ASC, c.id ASC
    `)
        .all();
    res.json(rows.map((r: any) => ({
        id: r.id,
        slug: r.slug,
        name_ar: r.name_ar,
        image_url: r.image_url,
        is_parts_or_accessories: Boolean(r.is_parts_or_accessories),
        sort_order: r.sort_order,
        listings_count: r.listings_count || 0,
    })));
}));
// Public Sliders
app.get('/api/sliders', asyncRoute(async (_req, res) => {
    const rows = await db
        .prepare(`SELECT * FROM sliders WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`)
        .all();
    res.json(rows.filter((r: any) => !previewOnlyPublicAssets.has(path.basename(String(r.image_url || '')))).map((r: any) => ({
        id: r.id,
        title: r.title,
        subtitle: r.subtitle,
        image_url: r.image_url,
        link_category_id: r.link_category_id ?? null,
        sort_order: r.sort_order,
        is_active: Boolean(r.is_active),
    })));
}));
// Smart Search Endpoint
app.get('/api/search', asyncRoute(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 200);
    const governorate = String(req.query.governorate || '').trim().slice(0, 60);
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const rawSort = String(req.query.sort || 'newest');
    const sort = (['newest', 'price_asc', 'price_desc'].includes(rawSort) ? rawSort : 'newest') as 'newest' | 'price_asc' | 'price_desc';
    const hideDemo = true;
    const conditionFilter = req.query.condition === 'new' || req.query.condition === 'used' ? req.query.condition : null;
    const brandFilter = String(req.query.brand || '').trim().slice(0, 80);
    const ignoredChips = String(req.query.ignoredChips || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15);
    const result = await runSmartSearch({
        dictionaryVersion:String(req.query.dictionaryVersion||'').slice(0,64),
        q,
        governorate,
        categoryId,
        minPrice,
        maxPrice,
        sort,
        hideDemo,
        ignoredChips,
        conditionFilter,
        brandFilter,
    }, formatListingRow);
    res.json(result);
}));
// Live Autocomplete Suggestions
app.get('/api/search/suggestions', asyncRoute(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 200);
    res.json(await getSmartSuggestions(q));
}));
// Public Listings
app.get('/api/listings', asyncRoute(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 200);
    const governorate = String(req.query.governorate || '').trim().slice(0, 60);
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const rawSort = String(req.query.sort || 'newest');
    const sort = (['newest', 'price_asc', 'price_desc'].includes(rawSort) ? rawSort : 'newest') as 'newest' | 'price_asc' | 'price_desc';
    const hideDemo = true;
    const result = await runSmartSearch({ q, governorate, categoryId, minPrice, maxPrice, sort, hideDemo }, formatListingRow);
    res.json(result.items);
}));
// Get single listing (pending/rejected restricted to owner or admin!)
app.get('/api/listings/:id', asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'معرف المنشور غير صالح.' });
        return;
    }
    const row = await db
        .prepare(`
      SELECT l.*, c.name_ar as category_name, c.slug as category_slug, c.is_parts_or_accessories
      FROM listings l
      JOIN categories c ON c.id = l.category_id
      WHERE l.id = ?
    `)
        .get(id) as any;
    if (!row) {
        res.status(404).json({ error: 'المنشور غير موجود أو تم حذفه.' });
        return;
    }
    const role = await verifyOwnerOrAdmin(req, res, row);
    if (row.is_demo && role !== 'admin') {
        res.status(404).json({ error: 'المنشور غير متاح.' });
        return;
    }
    if (row.status === 'pending' || row.status === 'rejected') {
        if (!role) {
            res.status(403).json({ error: 'هذا المنشور قيد المراجعة حالياً ولا يمكن عرضه للعامة بعد.' });
            return;
        }
    }
    res.json({
        listing: formatListingRow(row),
        isOwner: role === 'owner' || role === 'admin',
    });
}));
// Create listing: server ALWAYS enforces initialStatus = 'pending' and ignores any client role/status!
app.post('/api/listings', asyncRoute(async (req, res) => {
    if (!verifySameOrigin(req)) {
        res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
        return;
    }
    const { title, brand = '', category_id, governorate, area = '', model_year, engine_cc = null, motor_watts = null, condition, price_iqd, negotiable = false, phone, description, keywords = '', images, video_url = null, } = req.body || {};
    const errors: Record<string, string> = {};
    if (!governorate || typeof governorate !== 'string') {
        errors.governorate = 'يرجى اختيار المحافظة.';
    }
    const cat = await db.prepare(`SELECT * FROM categories WHERE id = ?`).get(Number(category_id)) as any;
    if (!cat) {
        errors.category_id = 'يرجى اختيار القسم المناسب.';
    }
    const service = isMaintenance(cat);
    let serviceDetails = null;
    if(service){try{serviceDetails=cleanServiceDetails(req.body?.service_details);}catch(error){errors.service_details=(error as Error).message;}}
    const cleanTitle = String(title || '').trim().slice(0, 120);
    if (cleanTitle.length < 3) {
        errors.title = cat?.is_parts_or_accessories
            ? 'يرجى إدخال اسم القطعة أو المنتج (3 أحرف على الأقل).'
            : 'يرجى إدخال اسم الدراجة (3 أحرف على الأقل).';
    }
    const parsedYear = model_year !== null && model_year !== undefined && model_year !== '' ? Number(model_year) : null;
    if (!cat?.is_parts_or_accessories && !service) {
        if (parsedYear === null || Number.isNaN(parsedYear) || parsedYear < 1970 || parsedYear > new Date().getFullYear() + 1) {
            errors.model_year = 'يرجى إدخال سنة صنع صحيحة.';
        }
    }
    else if (parsedYear !== null && (Number.isNaN(parsedYear) || parsedYear < 1970 || parsedYear > new Date().getFullYear() + 1)) {
        errors.model_year = 'سنة الصنع غير صحيحة.';
    }
    const parsedCc = engine_cc !== null && engine_cc !== undefined && engine_cc !== '' ? Number(engine_cc) : null;
    if (parsedCc !== null && (Number.isNaN(parsedCc) || parsedCc < 30 || parsedCc > 2500)) {
        errors.engine_cc = 'سعة المحرك (سي سي) يجب أن تكون بين 30 و 2500.';
    }
    const parsedWatts = motor_watts !== null && motor_watts !== undefined && motor_watts !== '' ? Number(motor_watts) : null;
    if (parsedWatts !== null && (Number.isNaN(parsedWatts) || parsedWatts < 100 || parsedWatts > 20000)) {
        errors.motor_watts = 'قدرة المحرك الكهربائي (واط) يجب أن تكون بين 100 و 20000.';
    }
    if (!service && condition !== 'new' && condition !== 'used') {
        errors.condition = 'يرجى تحديد الحالة (جديدة أو مستعملة).';
    }
    const parsedPrice = service && (price_iqd === null || price_iqd === undefined || price_iqd === '') ? 0 : Number(price_iqd);
    if (!Number.isInteger(parsedPrice) || parsedPrice < (service ? 0 : 1) || parsedPrice > 1000000000) {
        errors.price_iqd = 'يرجى إدخال السعر كرقم صحيح.';
    }
    const cleanPhone = normalizePhoneServer(phone);
    if (!/^07[3-9]\d{8}$/.test(cleanPhone)) {
        errors.phone = 'يرجى إدخال رقم هاتف عراقي صحيح (مثال: 07701234567).';
    }
    const cleanDesc = String(description || '').trim().slice(0, 3000);
    if (cleanDesc.length < 10) {
        errors.description = 'يرجى كتابة وصف واضح لا يقل عن 10 أحرف.';
    }
    const cleanImages = Array.isArray(images)
        ? images
            .map((img, idx) => {
            const safeUrl = sanitizeMediaUrl(img?.url, 'image');
            if (!safeUrl)
                return null;
            return { url: safeUrl, isCover: Boolean(img?.isCover) || idx === 0 };
        })
            .filter((x): x is {
            url: string;
            isCover: boolean;
        } => x !== null)
            .slice(0, 3)
        : [];
    if (cleanImages.length === 0) {
        errors.images = 'يرجى رفع صورة واحدة على الأقل بصيغة صالحة.';
    }
    else if (!cleanImages.some((i) => i.isCover)) {
        cleanImages[0].isCover = true;
    }
    if (Array.isArray(images) && images.length > 3) errors.images = 'الحد الأقصى هو 3 صور.';
    const cleanVideoUrl = video_url ? sanitizeMediaUrl(video_url, 'video') : null;
    if (video_url && !cleanVideoUrl) {
        errors.video_url = 'رابط الفيديو غير صالح.';
    }
    if (Object.keys(errors).length > 0) {
        res.status(400).json({ error: 'توجد حقول تتطلب المراجعة.', fieldErrors: errors });
        return;
    }
    const created = await db.transaction(async tx => {
    const uploadOwnerHash = getOwnerCookieHash(req);
    const mediaUrls = [...cleanImages.map(i => i.url), ...(cleanVideoUrl ? [cleanVideoUrl] : [])].filter(url => url.startsWith('/uploads/')).sort();
    const assets = await tx.prepare('SELECT filename,upload_token_hash,listing_id,kind FROM media_assets WHERE filename=ANY(?::text[]) ORDER BY filename FOR UPDATE').all(mediaUrls.map(url => path.basename(url)));
    for (const url of mediaUrls) {
        if (!url.startsWith('/uploads/'))
            continue;
        const asset = assets.find(asset => asset.filename === path.basename(url));
        if (!asset || asset.kind !== (url.startsWith('/uploads/images/') ? 'images' : 'videos') || asset.listing_id || !uploadOwnerHash || !safeEqualStrings(asset.upload_token_hash, uploadOwnerHash)) {
            res.status(403).json({ error: 'لا يمكنك استخدام ملفات رفعها مستخدم آخر.' });
            return;
        }
    }
    const duplicateKey=BigInt.asIntN(64,BigInt('0x'+sha256(JSON.stringify([cleanPhone,cleanTitle,cleanDesc,cat.id,parsedPrice])).slice(0,16))).toString();
    await tx.prepare('SELECT pg_advisory_xact_lock(?::bigint)').get(duplicateKey);
    const duplicates=await tx.prepare("SELECT id,price_iqd,price_unit,created_at FROM listings WHERE phone=? AND title=? AND description=? AND category_id=? AND status<>'rejected' AND created_at>=to_char(CURRENT_TIMESTAMP AT TIME ZONE 'UTC' - INTERVAL '24 hours','YYYY-MM-DD HH24:MI:SS')").all(cleanPhone,cleanTitle,cleanDesc,cat.id);
    const duplicate=duplicates.find(row=>listingPriceIQD(row)===parsedPrice);
    if(duplicate){res.status(409).json({error:'يوجد إعلان مطابق أُضيف خلال آخر 24 ساعة.'});return;}
    const ownerToken = generateToken(24);
    const ownerCode = generateOwnerCode();
    const initialStatus = 'pending'; // Exclusively pending on creation; Admin alone can approve!
    const ownerSidHash=sha256(getOrCreateOwnerMediaCookie(req,res));
    // Locks and the duplicate check above remain separate statements so a request
    // waiting on a concurrent publisher gets a fresh READ COMMITTED snapshot.
    // All successful creation writes and the returned row use one round trip.
    const createdRow=await tx.prepare(
      `WITH created AS (
       INSERT INTO listings(title,brand,category_id,governorate,area,model_year,engine_cc,motor_watts,condition,price_iqd,price_unit,negotiable,phone,description,keywords,images_json,video_url,status,is_demo,owner_token_hash,owner_code_hash,service_details)
       VALUES(?,?,?,?,?,?,?,?,?,?,'iqd',?,?,?,?,?,?,?,0,?,?,?::jsonb) RETURNING *),
      owner_grant AS (INSERT INTO owner_media_grants(token_hash,listing_id) SELECT ?,id FROM created ON CONFLICT DO NOTHING),
      linked AS (UPDATE media_assets SET listing_id=(SELECT id FROM created) WHERE filename=ANY(?::text[])),
      notified AS (INSERT INTO admin_notifications(type,title,body,target_section,target_id) SELECT ?,?,?,?,id FROM created)
      SELECT l.*,c.name_ar AS category_name,c.slug AS category_slug,c.is_parts_or_accessories FROM created l JOIN categories c ON c.id=l.category_id`
    ).get(cleanTitle,String(brand||'').trim().slice(0,80),cat.id,String(governorate).trim().slice(0,60),String(area||'').trim().slice(0,80),service?null:parsedYear,service?null:parsedCc?Math.round(parsedCc):null,service?null:parsedWatts?Math.round(parsedWatts):null,service?'used':condition,Math.round(parsedPrice),(service&&parsedPrice===0)||negotiable?1:0,cleanPhone,cleanDesc,String(keywords||'').trim().slice(0,300),JSON.stringify(cleanImages),cleanVideoUrl,initialStatus,sha256(ownerToken),sha256(ownerCode),serviceDetails?JSON.stringify(serviceDetails):null,ownerSidHash,mediaUrls.map(url=>path.basename(url)),'new_listing','طلب نشر دراجة/منتج جديد قيد المراجعة',`${cleanTitle} · ${String(governorate).trim()}`,'pending');
    return {
        listing: formatListingRow(createdRow),
        ownerToken,
        ownerCode,
    };
    });
    if (created) res.status(201).json(created);
}));
// Rate limit owner code verification to prevent brute force
const ownerCodeAttempts = new Map<string, {
    count: number;
    windowStart: number;
    lockedUntil: number;
}>();
setInterval(() => {
 const now=Date.now();
 for(const [key,value] of uploadRateLimits)if(now-value.windowStart>15*60*1000)uploadRateLimits.delete(key);
 for(const [key,value] of ownerCodeAttempts)if(now-value.windowStart>15*60*1000&&value.lockedUntil<=now)ownerCodeAttempts.delete(key);
},60000).unref();
app.post('/api/listings/:id/verify-owner', asyncRoute(async (req, res) => {
    if (!verifySameOrigin(req)) {
        res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
        return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'معرف المنشور غير صالح.' });
        return;
    }
    const key = `${getClientIp(req)}:${id}`;
    const now = Date.now();
    if (ownerCodeAttempts.size >= 10000 && !ownerCodeAttempts.has(key)) {res.status(429).json({error:'طلبات كثيرة.'});return;}
    const rec = ownerCodeAttempts.get(key);
    if (rec && rec.lockedUntil > now) {
        res.status(429).json({ error: 'تم تجاوز عدد المحاولات المسموح به، حاول لاحقاً.' });
        return;
    }
    const code = String(req.body?.ownerCode || '').trim().toUpperCase();
    const row = await db.prepare(`SELECT * FROM listings WHERE id = ?`).get(id) as any;
    if (!row) {
        res.status(404).json({ error: 'المنشور غير موجود.' });
        return;
    }
    if (!code || !safeEqualStrings(sha256(code), row.owner_code_hash)) {
        const fresh = !rec || now - rec.windowStart > 15 * 60 * 1000;
        const count = fresh ? 1 : rec.count + 1;
        const lockedUntil = count >= 8 ? now + 15 * 60 * 1000 : 0;
        ownerCodeAttempts.set(key, {
            count,
            windowStart: fresh ? now : rec.windowStart,
            lockedUntil,
        });
        res.status(403).json({ error: 'كود المالك غير صحيح.' });
        return;
    }
    ownerCodeAttempts.delete(key);
    const newToken = generateToken(24);
    await db.prepare(`UPDATE listings SET owner_token_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(sha256(newToken), id);
    const ownerSid = getOrCreateOwnerMediaCookie(req, res);
    await db.prepare(`INSERT OR IGNORE INTO owner_media_grants (token_hash, listing_id) VALUES (?, ?)`).run(sha256(ownerSid), id);
    res.json({ ownerToken: newToken });
}));
// Owner or Admin updates listing status
app.patch('/api/listings/:id/status', asyncRoute(async (req, res) => {
    if (!verifySameOrigin(req)) {
        res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
        return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'معرف المنشور غير صالح.' });
        return;
    }
    const row = await db.prepare(`SELECT * FROM listings WHERE id = ?`).get(id) as any;
    if (!row) {
        res.status(404).json({ error: 'المنشور غير موجود.' });
        return;
    }
    const role = await verifyOwnerOrAdmin(req, res, row);
    if (!role) {
        res.status(403).json({ error: 'غير مصرح لك بتعديل حالة هذا المنشور.' });
        return;
    }
    if (role === 'admin') {
        const adminSession = await getAdminSession(req, res, { touchActivity: true });
        const headerCsrf = String(req.headers['x-csrf-token'] || '').trim();
        if (!adminSession || !safeEqualStrings(headerCsrf, adminSession.csrfToken)) {
            res.status(403).json({ error: 'تعذر التحقق من رمز الحماية (CSRF).' });
            return;
        }
    }
    const nextStatus = String(req.body?.status || '');
    if (role === 'owner') {
        if (!['sold', 'approved'].includes(nextStatus)) {
            res.status(400).json({ error: 'الحالة غير صالحة.' });
            return;
        }
        if (row.status === 'pending' || row.status === 'rejected') {
            res.status(403).json({ error: 'لا يمكن تغيير حالة البيع قبل اعتماد المنشور من الإدارة.' });
            return;
        }
    }
    else if (!['pending', 'approved', 'sold', 'rejected'].includes(nextStatus)) {
        res.status(400).json({ error: 'الحالة غير صالحة.' });
        return;
    }
    const changed = await db.prepare("UPDATE listings SET status = ?, updated_at = datetime('now') WHERE id = ? AND (? = 'admin' OR status IN ('approved','sold'))").run(nextStatus,id,role);
    if(!changed.changes){res.status(403).json({error:'تغيرت صلاحية المنشور؛ أعد تحميله.'});return;}
    if (role === 'admin') {
        await logAudit('listing_status_changed', 'admin', getClientIp(req), 'listing', String(id), `status=${nextStatus}`);
    }
    const updated = await db
        .prepare(`SELECT l.*, c.name_ar as category_name, c.slug as category_slug, c.is_parts_or_accessories
       FROM listings l JOIN categories c ON c.id = l.category_id WHERE l.id = ?`)
        .get(id);
    res.json({ listing: formatListingRow(updated) });
}));
// Owner or Admin edits listing fields
app.patch('/api/listings/:id', asyncRoute(async (req, res) => {
    if (!verifySameOrigin(req)) {
        res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
        return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'معرف المنشور غير صالح.' });
        return;
    }
    const row = await db.prepare(`SELECT * FROM listings WHERE id = ?`).get(id) as any;
    if (!row) {
        res.status(404).json({ error: 'المنشور غير موجود.' });
        return;
    }
    const role = await verifyOwnerOrAdmin(req, res, row);
    if (!role) {
        res.status(403).json({ error: 'غير مصرح لك بتعديل هذا المنشور.' });
        return;
    }
    if (role === 'admin') {
        const adminSession = await getAdminSession(req, res, { touchActivity: true });
        const headerCsrf = String(req.headers['x-csrf-token'] || '').trim();
        if (!adminSession || !safeEqualStrings(headerCsrf, adminSession.csrfToken)) {
            res.status(403).json({ error: 'تعذر التحقق من رمز الحماية (CSRF).' });
            return;
        }
    }
    const body = req.body || {};
    const category=await db.prepare('SELECT slug FROM categories WHERE id=?').get(row.category_id);
    const service=isMaintenance(category);
    let serviceDetails=row.service_details;
    if(service){try{serviceDetails=cleanServiceDetails(body.service_details===undefined?row.service_details:body.service_details);}catch(error){res.status(400).json({error:(error as Error).message});return;}}
    const title = body.title !== undefined ? String(body.title).trim().slice(0, 120) : row.title;
    const brand = body.brand !== undefined ? String(body.brand).trim().slice(0, 80) : row.brand;
    const price_iqd = body.price_iqd !== undefined ? Number(body.price_iqd) : listingPriceIQD(row);
    const negotiable = body.negotiable !== undefined ? (body.negotiable ? 1 : 0) : row.negotiable;
    const area = body.area !== undefined ? String(body.area).trim().slice(0, 80) : row.area;
    const governorate = body.governorate !== undefined ? String(body.governorate).trim().slice(0, 60) : row.governorate;
    const description = body.description !== undefined ? String(body.description).trim().slice(0, 3000) : row.description;
    const keywords = body.keywords !== undefined ? String(body.keywords).trim().slice(0, 300) : row.keywords;
    const model_year = body.model_year !== undefined ? (body.model_year ? Number(body.model_year) : null) : row.model_year;
    const engine_cc = body.engine_cc !== undefined ? (body.engine_cc ? Number(body.engine_cc) : null) : row.engine_cc;
    const motor_watts = body.motor_watts !== undefined ? (body.motor_watts ? Number(body.motor_watts) : null) : row.motor_watts;
    const condition = body.condition === 'new' || body.condition === 'used' ? body.condition : row.condition;
    const phone = body.phone !== undefined ? normalizePhoneServer(body.phone) : row.phone;
    // Only Admin may alter status
    const status = role === 'admin' && ['pending', 'approved', 'sold', 'rejected'].includes(String(body.status || ''))
        ? String(body.status)
        : row.status;
    if (title.length < 3 ||
        !Number.isInteger(price_iqd) ||
        price_iqd < (service ? 0 : 1) || price_iqd > 1000000000 ||
        !governorate.trim() ||
        (model_year !== null && (!Number.isInteger(model_year) || model_year < 1970 || model_year > new Date().getFullYear() + 1)) ||
        (engine_cc !== null && (!Number.isInteger(engine_cc) || engine_cc < 30 || engine_cc > 2500)) ||
        (motor_watts !== null && (!Number.isInteger(motor_watts) || motor_watts < 100 || motor_watts > 20000)) ||
        description.length < 10 ||
        !/^07[3-9]\d{8}$/.test(phone)) {
        res.status(400).json({ error: 'يرجى التحقق من صحة البيانات المدخلة.' });
        return;
    }
    await db.prepare(`
    UPDATE listings
    SET title = ?, brand = ?, price_iqd = ?, price_unit = ?, negotiable = ?, area = ?, governorate = ?,
        description = ?, keywords = ?, model_year = ?, engine_cc = ?, motor_watts = ?,
        condition = ?, phone = ?, service_details = ?::jsonb, status = CASE WHEN ? = 'admin' THEN ? ELSE status END, updated_at = datetime('now')
    WHERE id = ?
  `).run(title, brand, priceForStorage(row, Math.round(price_iqd)), priceUnitForStorage(row, Math.round(price_iqd)), negotiable, area, governorate, description, keywords, service?null:model_year, service?null:engine_cc ? Math.round(engine_cc) : null, service?null:motor_watts ? Math.round(motor_watts) : null, condition, phone, service?JSON.stringify(serviceDetails):null, role, status, id);
    if (role === 'admin') {
        await logAudit('listing_updated', 'admin', getClientIp(req), 'listing', String(id));
    }
    const updated = await db
        .prepare(`SELECT l.*, c.name_ar as category_name, c.slug as category_slug, c.is_parts_or_accessories
       FROM listings l JOIN categories c ON c.id = l.category_id WHERE l.id = ?`)
        .get(id);
    res.json({ listing: formatListingRow(updated) });
}));
// Owner or Admin deletes listing
app.delete('/api/listings/:id', asyncRoute(async (req, res) => {
    if (!verifySameOrigin(req)) {
        res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
        return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'معرف المنشور غير صالح.' });
        return;
    }
    const row = await db.prepare(`SELECT * FROM listings WHERE id = ?`).get(id) as any;
    if (!row) {
        res.status(404).json({ error: 'المنشور غير موجود.' });
        return;
    }
    const role = await verifyOwnerOrAdmin(req, res, row);
    if (!role) {
        res.status(403).json({ error: 'غير مصرح لك بحذف هذا المنشور.' });
        return;
    }
    if (role === 'admin') {
        const adminSession = await getAdminSession(req, res, { touchActivity: true });
        const headerCsrf = String(req.headers['x-csrf-token'] || '').trim();
        if (!adminSession || !safeEqualStrings(headerCsrf, adminSession.csrfToken)) {
            res.status(403).json({ error: 'تعذر التحقق من رمز الحماية (CSRF).' });
            return;
        }
    }
    await db.prepare(`DELETE FROM listings WHERE id = ?`).run(id);
    if (role === 'admin') {
        await logAudit('listing_deleted', 'admin', getClientIp(req), 'listing', String(id));
    }
    res.json({ ok: true });
}));
// Report listing (only approved/sold public listings can be reported publicly)
app.post('/api/reports', asyncRoute(async (req, res) => {
    if (!verifySameOrigin(req)) {
        res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
        return;
    }
    const listing_id = Number(req.body?.listing_id);
    const reason = String(req.body?.reason || '').trim().slice(0, 120);
    const details = String(req.body?.details || '').trim().slice(0, 1000);
    if (!Number.isInteger(listing_id) || listing_id <= 0 || !reason) {
        res.status(400).json({ error: 'يرجى تحديد سبب الإبلاغ.' });
        return;
    }
    const exists = await db
        .prepare(`SELECT id, title, status FROM listings WHERE id = ? AND status IN ('approved', 'sold')`)
        .get(listing_id) as {
        id: number;
        title: string;
        status: string;
    } | undefined;
    if (!exists) {
        res.status(404).json({ error: 'المنشور غير موجود.' });
        return;
    }
    await db.prepare(`INSERT INTO reports (listing_id, reason, details) VALUES (?, ?, ?)`).run(listing_id, reason, details);
    await db.prepare(`INSERT INTO admin_notifications (type, title, body, target_section, target_id) VALUES (?, ?, ?, ?, ?)`).run('new_report', `بلاغ جديد على: ${exists.title}`, reason, 'reports', listing_id);
    res.status(201).json({ ok: true });
}));
// Track unique public visits
app.post('/api/analytics/visit', asyncRoute(async (req, res) => {
    if (await getAdminSession(req, res, { touchActivity: false })) {
        res.json({ counted: false });
        return;
    }
    const sessionId = String(req.body?.sessionId || '').trim();
    if (!sessionId || sessionId.length > 128) {
        res.status(400).json({ error: 'جلسة غير صالحة.' });
        return;
    }
    const info = await db.prepare(`INSERT OR IGNORE INTO site_visits (session_id) VALUES (?)`).run(sessionId);
    res.json({ counted: info.changes > 0 });
}));
app.use('/api',createExperienceRouter({database:db,requireAdmin:asyncRoute(requireAdmin),getSession:(req,res)=>getAdminSession(req,res,{touchActivity:false}),sameOrigin:verifySameOrigin,ownerToken:(req,res,create)=>{const existing=parseCookies(req)[OWNER_COOKIE_NAME]||'';return create?getOrCreateOwnerMediaCookie(req,res):/^[a-f0-9]{32,128}$/.test(existing)?existing:'';}}));
const notificationService=createNotificationService({database:db,sameOrigin:verifySameOrigin,owner:(req,res,create)=>{const existing=parseCookies(req)[OWNER_COOKIE_NAME]||'';return create?getOrCreateOwnerMediaCookie(req,res):/^[a-f0-9]{32,128}$/.test(existing)?existing:'';}});
app.use('/api',notificationService.router);
notificationService.start();

// ================= ADMIN AUTH & HARDENED MANAGEMENT =================
const PIN_MAX_ATTEMPTS = 5;
const PIN_WINDOW_MS = 15 * 60 * 1000;
function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
async function createAdminSession(req:Request,res:Response,pinHash:string):Promise<void>{
    const clientKey=getClientIp(req),now=Date.now(),sessionToken=generateToken(32),csrfToken=generateToken(32),expiresAt=now+MAX_SESSION_MS;
    const remembered=await db.transaction(async tx=>{
      const current=await tx.prepare("SELECT value FROM admin_settings WHERE key='admin_pin_hash' FOR UPDATE").get();
      if(current?.value!==pinHash)return null;
      await tx.prepare(`WITH cleared AS (DELETE FROM admin_auth_rate_limits WHERE client_key=?),
        pruned AS (DELETE FROM admin_sessions WHERE expires_at<? OR last_activity_at<?),
        created AS (INSERT INTO admin_sessions(token_hash,username,role,csrf_token,last_activity_at,expires_at,ip_address,user_agent) VALUES (?,'admin','admin',?,?,?,?,?) RETURNING token_hash)
        INSERT INTO admin_audit_logs(event_type,actor,ip_address,target_type,target_id,details) SELECT 'login_success','admin',?,'session','','' FROM created`).run(clientKey,now,now-IDLE_TIMEOUT_MS,sha256(sessionToken),csrfToken,now,expiresAt,clientKey,String(req.headers['user-agent']||'').slice(0,200),clientKey);
      return rememberAdminDevice(tx,pinHash,String(req.headers['user-agent']||''),parseCookies(req)[ADMIN_DEVICE_COOKIE_NAME]||'',sha256(sessionToken));
    });
    if(!remembered){res.status(401).json({error:'Authentication state changed; retry sign-in.'});return;}
    setCookie(req,res,ADMIN_COOKIE_NAME,sessionToken,Math.floor(MAX_SESSION_MS/1000));
    setCookie(req,res,ADMIN_DEVICE_COOKIE_NAME,remembered,rememberedDeviceLifetime/1000);
    res.json({authenticated:true,username:'admin',role:'admin',csrfToken});
}
app.get('/api/admin/auth-status',createRateLimit(60,60000), asyncRoute(async (req, res) => {
    let session = await getAdminSession(req, res, { touchActivity: false });
    if ((!session||session.role!=='admin')&&verifySameOrigin(req)&&req.get('X-Requested-With')==='Darajati-Client') {
      const token=parseCookies(req)[ADMIN_DEVICE_COOKIE_NAME]||'';
      const restored=await restoreAdminDevice(db,token,String(req.headers['user-agent']||''),getClientIp(req),MAX_SESSION_MS);
      if(restored?.retryable){res.json({authenticated:false,username:null,csrfToken:null,retryable:true});return;}
      if(restored&&!restored.retryable){setCookie(req,res,ADMIN_COOKIE_NAME,restored.sid,MAX_SESSION_MS/1000);setCookie(req,res,ADMIN_DEVICE_COOKIE_NAME,restored.token,restored.remainingMs/1000);session={username:'admin',role:'admin',csrfToken:restored.csrf,tokenHash:sha256(restored.sid)};}
    }
    if (!session || session.role!=='admin') {res.json({ authenticated: false, username: null, csrfToken: null });return;}
    res.json({authenticated:true,username:session.username,role:session.role,csrfToken:session.csrfToken});
}));
app.post('/api/admin/verify-pin', asyncRoute(async (req, res) => {
    if (!verifySameOrigin(req)) {
        res.status(403).json({ error: 'تعذّر المتابعة' });
        return;
    }
    if (req.headers['x-requested-with'] !== 'Darajati-Client') {
        res.status(403).json({ error: 'تعذّر المتابعة' });
        return;
    }
    const clientKey = getClientIp(req);
    const now = Date.now();
    const authData=await db.prepare("SELECT (SELECT value FROM admin_settings WHERE key='admin_pin_hash') AS pin_hash,(SELECT row_to_json(r) FROM admin_auth_rate_limits r WHERE client_key=?) AS rate").get(clientKey);
    const rateRow=authData.rate;
    if (rateRow && rateRow.locked_until > now) {
        const minutesLeft = Math.max(1, Math.ceil((rateRow.locked_until - now) / 60000));
        await logAudit('login_rate_limited', 'anonymous', clientKey, 'auth', '', `locked_minutes=${minutesLeft}`);
        res.setHeader('Retry-After', String(Math.ceil((rateRow.locked_until - now) / 1000)));
        res.status(429).json({
            error: 'تعذّر المتابعة مؤقتاً، حاول لاحقاً',
        });
        return;
    }
    const customPinRow={value:authData.pin_hash};
    if (!customPinRow?.value || !customPinRow.value.includes(':')) {
        res.status(503).json({
            error: 'تعذّر المتابعة',
        });
        return;
    }
    const normalizedPin = normalizeDigitsServer(String(req.body?.pin || ''));
    const isMatch = normalizedPin.length >= 4 &&
        normalizedPin.length <= 128 &&
        await verifyPasswordAsync(normalizedPin, customPinRow.value);
    if (!isMatch) {
        const freshWindow = !rateRow || now - rateRow.first_fail_at > PIN_WINDOW_MS;
        const nextCount = freshWindow ? 1 : rateRow.fail_count + 1;
        const prevLockLevel = freshWindow ? 0 : rateRow.lock_level;
        let nextLockLevel = prevLockLevel;
        let lockedUntil = 0;
        if (nextCount >= PIN_MAX_ATTEMPTS) {
            nextLockLevel = Math.min(5, prevLockLevel + 1);
            const lockMinutes = Math.min(60, 5 * Math.pow(2, nextLockLevel - 1));
            lockedUntil = now + lockMinutes * 60 * 1000;
        }
        await db.prepare(`
      INSERT INTO admin_auth_rate_limits (client_key, fail_count, lock_level, first_fail_at, locked_until, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(client_key) DO UPDATE SET
        fail_count = excluded.fail_count,
        lock_level = excluded.lock_level,
        first_fail_at = excluded.first_fail_at,
        locked_until = excluded.locked_until,
        updated_at = excluded.updated_at
    `).run(clientKey, nextCount >= PIN_MAX_ATTEMPTS ? 0 : nextCount, nextLockLevel, freshWindow ? now : rateRow.first_fail_at, lockedUntil, now);
        await logAudit('login_failed', 'anonymous', clientKey, 'auth', '', `attempt=${nextCount}`);
        // Progressive exponential delay against brute force
        const delayMs = Math.min(3500, nextCount * 600);
        await sleep(delayMs);
        if (lockedUntil > 0) {
            res.setHeader('Retry-After', String(Math.ceil((lockedUntil - now) / 1000)));
            res.status(429).json({
                error: 'تعذّر المتابعة مؤقتاً، حاول لاحقاً',
            });
            return;
        }
        res.status(401).json({ error: 'تعذّر المتابعة' });
        return;
    }
    await createAdminSession(req,res,customPinRow.value);
}));
app.post('/api/admin/search-entry', asyncRoute(async (req,res)=>{
    if(!verifySameOrigin(req)||req.get('X-Requested-With')!=='Darajati-Client'){
      res.status(403).json({error:'تعذّر التحقق من مصدر الطلب.'});return;
    }
    const candidate=normalizeDigitsServer(String(req.body?.pin||'')).trim();
    if(!isBareAdminSearchPin(candidate)){res.status(400).json({error:'صيغة إدخال الإدارة غير صالحة.'});return;}
    const pinHash=await db.prepare("SELECT value FROM admin_settings WHERE key='admin_pin_hash'").get();
    if(!pinHash?.value||!pinHash.value.includes(':')){res.status(503).json({error:'تعذر التحقق من إعداد الإدارة.'});return;}
    if(!await verifyPasswordAsync(candidate,pinHash.value)){res.status(401).json({error:'تعذر التحقق من رمز الإدارة.'});return;}
    await createAdminSession(req,res,pinHash.value);
}));
app.post('/api/admin/logout', asyncRoute(async (req, res) => {
    if (!verifySameOrigin(req)) {
        res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
        return;
    }
    const session = await getAdminSession(req, res, { touchActivity: false });
    if (session) {
        const headerCsrf = String(req.headers['x-csrf-token'] || '').trim();
        if (!safeEqualStrings(headerCsrf, session.csrfToken) && req.headers['x-requested-with'] !== 'Darajati-Client') {
            res.status(403).json({ error: 'طلب غير مصرح به.' });
            return;
        }
        await db.prepare(`DELETE FROM admin_sessions WHERE token_hash = ?`).run(session.tokenHash);
        await logAudit('logout', session.username, getClientIp(req), 'session', '');
    }
    await revokeAdminDevice(db,parseCookies(req)[ADMIN_DEVICE_COOKIE_NAME]||'');
    clearCookie(req,res,ADMIN_DEVICE_COOKIE_NAME);
    clearCookie(req, res, ADMIN_COOKIE_NAME);
    res.json({ ok: true });
}));
// Admin Listings
app.get('/api/admin/listings', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const status = String(req.query.status || 'all');
    const validStatus = ['pending', 'approved', 'sold', 'rejected'].includes(status);
    const where = validStatus ? `WHERE l.status = ?` : '';
    const params = validStatus ? [status] : [];
    const rows = await db
        .prepare(`
      SELECT l.*, c.name_ar as category_name, c.slug as category_slug, c.is_parts_or_accessories
      FROM listings l
      JOIN categories c ON c.id = l.category_id
      ${where}
      ORDER BY ${validStatus?"l.created_at DESC,l.id DESC":"CASE WHEN l.status = 'pending' THEN 0 ELSE 1 END,l.created_at DESC,l.id DESC"}
    `)
        .all(...params);
    res.json(rows.map(formatListingRow));
}));
app.get('/api/admin/listings/:id', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'معرف المنشور غير صالح.' });
        return;
    }
    const row = await db
        .prepare(`SELECT l.*, l.xmin::text AS edit_version, c.name_ar as category_name, c.slug as category_slug, c.is_parts_or_accessories
       FROM listings l JOIN categories c ON c.id = l.category_id WHERE l.id = ?`)
        .get(id) as any;
    if (!row) {
        res.status(404).json({ error: 'المنشور غير موجود أو تم حذفه.' });
        return;
    }
    res.json({ listing: formatListingRow(row), isOwner: true });
}));
app.patch('/api/admin/listings/:id/status',asyncRoute(requireAdmin),asyncRoute(async(req,res)=>{
 const id=Number(req.params.id),status=String(req.body?.status||'');
 if(!Number.isSafeInteger(id)||id<=0||!['pending','approved','sold','rejected'].includes(status)){res.status(400).json({error:'معرف المنشور أو الحالة غير صالح.'});return;}
 // One atomic query changes the row, records the audit and returns the card.
 const updated=await db.prepare(`WITH changed AS (UPDATE listings SET status=?,updated_at=datetime('now') WHERE id=? RETURNING *),
 audit AS (INSERT INTO admin_audit_logs(event_type,actor,ip_address,target_type,target_id,details)
 SELECT 'listing_status_changed','admin',?,'listing',id::text,? FROM changed)
 SELECT l.*,c.name_ar AS category_name,c.slug AS category_slug,c.is_parts_or_accessories FROM changed l JOIN categories c ON c.id=l.category_id`).get(status,id,getClientIp(req).slice(0,80),`status=${status}`);
 if(!updated){res.status(404).json({error:'المنشور غير موجود.'});return;}
 res.json({listing:formatListingRow(updated)});
}));
app.patch('/api/admin/listings/:id', asyncRoute(requireAdmin), asyncRoute(async (req,res)=>{
 const result=await editAdminListing(Number(req.params.id),req.body||{},getOwnerCookieHash(req),sanitizeMediaUrl,normalizePhoneServer);
 if(result.ok===false){res.status(result.status).json({error:result.error});return;}
 await logAudit('listing_updated','admin',getClientIp(req),'listing',String(req.params.id));
 res.json({listing:formatListingRow(result.row)});
}));
app.delete('/api/admin/listings/:id', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'معرف المنشور غير صالح.' });
        return;
    }
    const info = await db.prepare(`WITH removed AS (DELETE FROM listings WHERE id = ? RETURNING id),
        audit AS (INSERT INTO admin_audit_logs (event_type,actor,ip_address,target_type,target_id,details)
        SELECT 'listing_deleted','admin',?,'listing',id::text,'' FROM removed)
        SELECT id FROM removed`).get(id, getClientIp(req).slice(0,80));
    if (!info) {
        res.status(404).json({ error: 'المنشور غير موجود.' });
        return;
    }
    res.json({ ok: true });
}));
app.delete('/api/admin/demo-listings', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const info = await db.prepare(`DELETE FROM listings WHERE is_demo = 1`).run();
    await logAudit('demo_listings_deleted', 'admin', getClientIp(req), 'listings', 'demo', `deleted=${info.changes}`);
    res.json({ deleted: info.changes });
}));
// Admin Categories
app.post('/api/admin/categories', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const name_ar = String(req.body?.name_ar || '').trim().slice(0, 80);
    const slug = String(req.body?.slug || `cat-${Date.now()}`).trim().slice(0, 64);
    const image_url = sanitizeMediaUrl(req.body?.image_url, 'image');
    const is_parts_or_accessories = req.body?.is_parts_or_accessories ? 1 : 0;
    const sort_order = Number(req.body?.sort_order || 10);
    if (!name_ar || !image_url) {
        res.status(400).json({ error: 'يرجى إدخال اسم القسم ورفع صورة صالحة للقسم.' });
        return;
    }
    try {
        const result = await db
            .prepare(`INSERT INTO categories (slug, name_ar, image_url, is_parts_or_accessories, sort_order) VALUES (?, ?, ?, ?, ?)`)
            .run(slug, name_ar, image_url, is_parts_or_accessories, Number.isFinite(sort_order) ? sort_order : 10);
        const created = await db.prepare(`SELECT * FROM categories WHERE id = ?`).get(result.lastInsertRowid) as any;
        await logAudit('category_created', 'admin', getClientIp(req), 'category', String(created.id), name_ar);
    invalidateSearchMetadata();
        res.status(201).json({
            ...created,
            is_parts_or_accessories: Boolean(created.is_parts_or_accessories),
        });
    }
    catch {
        res.status(400).json({ error: 'تعذر إضافة القسم، قد يكون الاسم أو المعرف مستخدماً مسبقاً.' });
    }
}));
app.patch('/api/admin/categories/:id', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db.prepare(`SELECT * FROM categories WHERE id = ?`).get(id) as any;
    if (!existing) {
        res.status(404).json({ error: 'القسم غير موجود.' });
        return;
    }
    const name_ar = req.body?.name_ar !== undefined ? String(req.body.name_ar).trim().slice(0, 80) : existing.name_ar;
    const image_url = req.body?.image_url !== undefined ? sanitizeMediaUrl(req.body.image_url, 'image') : existing.image_url;
    if (!name_ar || !image_url) {
        res.status(400).json({ error: 'بيانات القسم أو رابط الصورة غير صالح.' });
        return;
    }
    const is_parts_or_accessories = req.body?.is_parts_or_accessories !== undefined
        ? req.body.is_parts_or_accessories
            ? 1
            : 0
        : existing.is_parts_or_accessories;
    const sort_order = req.body?.sort_order !== undefined ? Number(req.body.sort_order) : existing.sort_order;
    await db.prepare(`UPDATE categories SET name_ar = ?, image_url = ?, is_parts_or_accessories = ?, sort_order = ? WHERE id = ?`).run(name_ar, image_url, is_parts_or_accessories, Number.isFinite(sort_order) ? sort_order : 10, id);
    await logAudit('category_updated', 'admin', getClientIp(req), 'category', String(id), name_ar);
    invalidateSearchMetadata();
    const updated = await db.prepare(`SELECT * FROM categories WHERE id = ?`).get(id) as any;
    res.json({ ...updated, is_parts_or_accessories: Boolean(updated.is_parts_or_accessories) });
}));
app.delete('/api/admin/categories/:id', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    const permanent=await db.prepare('SELECT slug FROM categories WHERE id=?').get(id);
    if(isMaintenance(permanent)){res.status(403).json({error:'قسم صيانة الدراجات دائم ولا يمكن حذفه.'});return;}
    const count = (await db.prepare(`SELECT COUNT(*) as cnt FROM listings WHERE category_id = ?`).get(id) as {
        cnt: number;
    }).cnt;
    if (count > 0) {
        res.status(400).json({ error: 'لا يمكن حذف قسم يحتوي على منشورات حالية. احذف أو انقل المنشورات أولاً.' });
        return;
    }
    await db.prepare(`DELETE FROM categories WHERE id = ?`).run(id);
    await logAudit('category_deleted', 'admin', getClientIp(req), 'category', String(id));
    invalidateSearchMetadata();
    res.json({ ok: true });
}));
// Admin Sliders
function sanitizeSliderImage(value: unknown): string | null {
    if (typeof value === 'string' && /^\/marketing\/slider-v1\/(?:0[1-9]|1[0-9]|20)\.webp$/.test(value)) return value;
    return sanitizeMediaUrl(value, 'image');
}
app.get('/api/admin/sliders', asyncRoute(requireAdmin), asyncRoute(async (_req, res) => {
    const rows = await db.prepare(`SELECT * FROM sliders ORDER BY sort_order ASC, id ASC`).all();
    res.json(rows.map((r: any) => ({ ...r, is_active: Boolean(r.is_active) })));
}));
app.post('/api/admin/sliders', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const subtitle = String(req.body?.subtitle || '').trim().slice(0, 240);
    const image_url = sanitizeSliderImage(req.body?.image_url);
    const link_category_id = req.body?.link_category_id ? Number(req.body.link_category_id) : null;
    const sort_order = Number(req.body?.sort_order || 1);
    const is_active = req.body?.is_active !== false ? 1 : 0;
    if (!title || !image_url) {
        res.status(400).json({ error: 'يرجى إدخال عنوان الشريحة ورفع صورة صالحة.' });
        return;
    }
    const result = await db
        .prepare(`INSERT INTO sliders (title, subtitle, image_url, link_category_id, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?)`)
        .run(title, subtitle, image_url, link_category_id, Number.isFinite(sort_order) ? sort_order : 1, is_active);
    const created = await db.prepare(`SELECT * FROM sliders WHERE id = ?`).get(result.lastInsertRowid) as any;
    await logAudit('slider_created', 'admin', getClientIp(req), 'slider', String(created.id), title);
    res.status(201).json({ ...created, is_active: Boolean(created.is_active) });
}));
app.patch('/api/admin/sliders/:id', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db.prepare(`SELECT * FROM sliders WHERE id = ?`).get(id) as any;
    if (!existing) {
        res.status(404).json({ error: 'الشريحة غير موجودة.' });
        return;
    }
    const title = req.body?.title !== undefined ? String(req.body.title).trim().slice(0, 120) : existing.title;
    const subtitle = req.body?.subtitle !== undefined ? String(req.body.subtitle).trim().slice(0, 240) : existing.subtitle;
    const image_url = req.body?.image_url !== undefined ? sanitizeSliderImage(req.body.image_url) : existing.image_url;
    if (!title || !image_url) {
        res.status(400).json({ error: 'عنوان الشريحة أو رابط الصورة غير صالح.' });
        return;
    }
    const link_category_id = req.body?.link_category_id !== undefined
        ? req.body.link_category_id
            ? Number(req.body.link_category_id)
            : null
        : existing.link_category_id;
    const sort_order = req.body?.sort_order !== undefined ? Number(req.body.sort_order) : existing.sort_order;
    const is_active = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;
    await db.prepare(`UPDATE sliders SET title = ?, subtitle = ?, image_url = ?, link_category_id = ?, sort_order = ?, is_active = ? WHERE id = ?`).run(title, subtitle, image_url, link_category_id, Number.isFinite(sort_order) ? sort_order : 1, is_active, id);
    await logAudit('slider_updated', 'admin', getClientIp(req), 'slider', String(id), title);
    const updated = await db.prepare(`SELECT * FROM sliders WHERE id = ?`).get(id) as any;
    res.json({ ...updated, is_active: Boolean(updated.is_active) });
}));
app.delete('/api/admin/sliders/:id', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    await db.prepare(`DELETE FROM sliders WHERE id = ?`).run(id);
    await logAudit('slider_deleted', 'admin', getClientIp(req), 'slider', String(id));
    res.json({ ok: true });
}));
// Admin Reports
app.get('/api/admin/reports', asyncRoute(requireAdmin), asyncRoute(async (_req, res) => {
    const rows = await db
        .prepare(`
      SELECT r.*, l.title as listing_title, l.status as listing_status
      FROM reports r
      JOIN listings l ON l.id = r.listing_id
      ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.created_at DESC
    `)
        .all();
    res.json(rows);
}));
app.patch('/api/admin/reports/:id', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    const status = String(req.body?.status || '');
    if (!['open', 'reviewed', 'dismissed'].includes(status)) {
        res.status(400).json({ error: 'حالة البلاغ غير صالحة.' });
        return;
    }
    await db.prepare(`UPDATE reports SET status = ? WHERE id = ?`).run(status, id);
    await logAudit('report_updated', 'admin', getClientIp(req), 'report', String(id), `status=${status}`);
    res.json({ ok: true });
}));
// Admin Overview Stats & Charts
app.get('/api/admin/overview', asyncRoute(requireAdmin), asyncRoute(async(req,res)=>{res.json(await adminOverview(Number(req.query.days)===30?30:7));}));
// Admin Global Search
app.get('/api/admin/search', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 120);
    if (!q) {
        res.json({ listings: [], categories: [] });
        return;
    }
    const like = `%${q}%`;
    const listings = (await db
        .prepare(`
      SELECT l.*, c.name_ar as category_name, c.slug as category_slug, c.is_parts_or_accessories
      FROM listings l
      JOIN categories c ON c.id = l.category_id
      WHERE l.title LIKE ? OR l.brand LIKE ? OR l.keywords LIKE ? OR l.description LIKE ? OR l.governorate LIKE ? OR c.name_ar LIKE ?
      ORDER BY l.created_at DESC
      LIMIT 30
    `)
        .all(like, like, like, like, like, like)).map(formatListingRow);
    const categories = (await db
        .prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM listings l WHERE l.category_id = c.id AND l.status != 'rejected') as listings_count
      FROM categories c
      WHERE c.name_ar LIKE ?
      ORDER BY c.sort_order ASC
    `)
        .all(like)).map((r: any) => ({
        ...r,
        is_parts_or_accessories: Boolean(r.is_parts_or_accessories),
    }));
    res.json({ listings, categories });
}));
// Admin Notifications
app.post('/api/admin/notifications/broadcast', asyncRoute(requireAdmin), asyncRoute(async(req,res)=>{
    const title=typeof req.body.title==='string'?req.body.title.trim():'';
    if(!title||title.length>120){res.status(400).json({error:'أدخل نص إشعار من 1 إلى 120 حرفاً.'});return;}
    await db.prepare("INSERT INTO admin_notifications(type,title,target_section) VALUES('broadcast',?,'notifications')").run(title);
    res.status(201).json({ok:true});
}));
app.get('/api/admin/notifications', asyncRoute(requireAdmin), asyncRoute(async (_req, res) => {
    const rows = await db
        .prepare(`SELECT * FROM admin_notifications ORDER BY is_read ASC, created_at DESC, id DESC LIMIT 100`)
        .all() as any[];
    res.json(rows.map((r) => ({ ...r, is_read: Boolean(r.is_read) })));
}));
app.patch('/api/admin/notifications/:id/read', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    await db.prepare(`UPDATE admin_notifications SET is_read = 1 WHERE id = ?`).run(id);
    res.json({ ok: true });
}));
app.post('/api/admin/notifications/read-all', asyncRoute(requireAdmin), asyncRoute(async (_req, res) => {
    await db.prepare(`UPDATE admin_notifications SET is_read = 1 WHERE is_read = 0`).run();
    res.json({ ok: true });
}));
// Admin Security Audit Logs (read-only)
app.get('/api/admin/audit-logs', asyncRoute(requireAdmin), asyncRoute(async (_req, res) => {
    const rows = await db
        .prepare(`SELECT id, event_type, actor, ip_address, target_type, target_id, details, created_at
       FROM admin_audit_logs ORDER BY id DESC LIMIT 50`)
        .all();
    res.json(rows);
}));
// Admin Settings
app.get('/api/admin/settings', asyncRoute(requireAdmin), asyncRoute(async (_req, res) => {
    const rows = await db
        .prepare(`SELECT key, value FROM admin_settings WHERE key NOT IN ('admin_pin_hash','experience_content_v1','admin_device_tokens_v1','admin_recovery_applied_v1')`)
        .all() as Array<{
        key: string;
        value: string;
    }>;
    const settings: Record<string, string> = {};
    for (const r of rows)
        settings[r.key] = r.value;
    res.json(settings);
}));
app.patch('/api/admin/settings', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const allowed = ['platform_name', 'support_phone', 'moderation_note'];
    const upsert = db.prepare(`INSERT INTO admin_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`);
    const body = req.body || {};
    for (const key of allowed) {
        if (body[key] !== undefined) {
            await upsert.run(key, String(body[key]).slice(0, 500));
        }
    }
    await logAudit('settings_updated', 'admin', getClientIp(req), 'settings', '');
    res.json({ ok: true });
}));
// Change Admin PIN / Passphrase (requires verifying current PIN, hashes with scrypt, invalidates ALL prior sessions)
app.post('/api/admin/settings/pin', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const currentPin = normalizeDigitsServer(String(req.body?.currentPin || ''));
    const newPin = normalizeDigitsServer(String(req.body?.newPin || ''));
    const pinRow = await db.prepare(`SELECT value FROM admin_settings WHERE key = 'admin_pin_hash'`).get() as {
        value: string;
    } | undefined;
    if (!pinRow?.value || !currentPin || !await verifyPasswordAsync(currentPin, pinRow.value)) {
        await logAudit('pin_change_failed', 'admin', getClientIp(req), 'settings', '', 'الرمز الحالي غير صحيح');
        res.status(403).json({ error: 'الرمز الحالي غير صحيح.' });
        return;
    }
    if ((!isBareAdminSearchPin(newPin)&&!isReservedSearchText(newPin)) || newPin.length < 7 || newPin.length > 128) {
        res.status(400).json({ error: 'استخدم رمزاً من 7 إلى 128 خانة بصيغة مقبولة.' });
        return;
    }
    const newHash=hashPassword(newPin),now=Date.now(),nextSessionToken=generateToken(32),nextCsrfToken=generateToken(32);
    const remembered=await db.transaction(async tx=>{
      const current=await tx.prepare("SELECT value FROM admin_settings WHERE key='admin_pin_hash' FOR UPDATE").get();if(current?.value!==pinRow.value)return null;
      await tx.prepare("UPDATE admin_settings SET value=?,updated_at=datetime('now') WHERE key='admin_pin_hash'").run(newHash);
      await tx.prepare('DELETE FROM admin_sessions').run();await revokeAllAdminDevices(tx);
      await tx.prepare("INSERT INTO admin_sessions(token_hash,username,role,csrf_token,last_activity_at,expires_at,ip_address,user_agent) VALUES(?,'admin','admin',?,?,?,?,?)").run(sha256(nextSessionToken),nextCsrfToken,now,now+MAX_SESSION_MS,getClientIp(req),String(req.headers['user-agent']||'').slice(0,200));
      return rememberAdminDevice(tx,newHash,String(req.headers['user-agent']||''),'',sha256(nextSessionToken));
    });
    if(!remembered){res.status(409).json({error:'Authentication state changed; retry.'});return;}
    setCookie(req,res,ADMIN_COOKIE_NAME,nextSessionToken,MAX_SESSION_MS/1000);setCookie(req,res,ADMIN_DEVICE_COOKIE_NAME,remembered,rememberedDeviceLifetime/1000);
    await logAudit('pin_changed', 'admin', getClientIp(req), 'settings', '', 'تم تغيير رمز الإدارة وإبطال جميع الجلسات السابقة');
    res.json({ ok: true, csrfToken: nextCsrfToken });
}));
// Admin Managed Synonym Dictionary CRUD
app.get('/api/admin/synonyms', asyncRoute(requireAdmin), asyncRoute(async (_req, res) => {
    const rows = await db
        .prepare(`
      SELECT s.*, c.name_ar as category_name, c.slug as category_slug
      FROM search_synonyms s
      LEFT JOIN categories c ON c.id = s.category_id
      ORDER BY CASE WHEN s.is_active = 0 AND s.target_type = 'ambiguous' THEN 0 ELSE 1 END, s.id DESC
    `)
        .all() as any[];
    const brands = (await db
        .prepare(`SELECT DISTINCT brand FROM listings WHERE brand != ''
       UNION
       SELECT DISTINCT canonical_value as brand FROM search_synonyms WHERE target_type = 'brand' AND canonical_value != ''`)
        .all()).map((r: any) => r.brand);
    res.json({
        synonyms: rows.map((r) => {
            let options = [];
            try {
                options = JSON.parse(r.disambiguation_options_json || '[]');
            }
            catch {
                options = [];
            }
            return {
                id: r.id,
                term: r.term,
                normalized_term: r.normalized_term,
                target_type: r.target_type,
                canonical_value: r.canonical_value,
                category_id: r.category_id ?? null,
                category_name: r.category_name ?? null,
                category_slug: r.category_slug ?? null,
                disambiguation_options: options,
                is_active: Boolean(r.is_active),
                notes: r.notes || '',
                created_at: r.created_at,
                updated_at: r.updated_at,
            };
        }),
        knownBrands: brands,
    });
}));
app.post('/api/admin/synonyms', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const term = String(req.body?.term || '').trim().slice(0, 80);
    const target_type = String(req.body?.target_type || '').trim();
    const canonical_value = String(req.body?.canonical_value || '').trim().slice(0, 120);
    if(isReservedSearchText(term)||isReservedSearchText(canonical_value)||isReservedSearchText(JSON.stringify(req.body?.disambiguation_options||[]))){res.status(400).json({error:'بيانات المصطلح غير صالحة.'});return;}
    const category_id = req.body?.category_id ? Number(req.body.category_id) : null;
    const disambiguation_options = Array.isArray(req.body?.disambiguation_options)
        ? req.body.disambiguation_options.slice(0, 10)
        : [];
    const is_active = req.body?.is_active !== false ? 1 : 0;
    const notes = String(req.body?.notes || '').trim().slice(0, 240);
    if (!term || !['brand', 'category', 'keyword', 'ambiguous'].includes(target_type)) {
        res.status(400).json({ error: 'يرجى إدخال المصطلح وتحديد نوع الربط.' });
        return;
    }
    let resolvedCanonical = canonical_value;
    if (target_type === 'category' && category_id) {
        const cat = await db.prepare(`SELECT slug, name_ar FROM categories WHERE id = ?`).get(category_id) as any;
        if (!cat) {
            res.status(400).json({ error: 'القسم المحدد غير موجود.' });
            return;
        }
        if (!resolvedCanonical)
            resolvedCanonical = cat.slug;
    }
    const normalized_term = normalizeArabicText(term);
    const result = await db
        .prepare(`
      INSERT INTO search_synonyms (
        term, normalized_term, target_type, canonical_value, category_id, disambiguation_options_json, is_active, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
        .run(term, normalized_term, target_type, resolvedCanonical, category_id, JSON.stringify(disambiguation_options), is_active, notes);
    const created = await db
        .prepare(`SELECT s.*, c.name_ar as category_name, c.slug as category_slug
       FROM search_synonyms s LEFT JOIN categories c ON c.id = s.category_id WHERE s.id = ?`)
        .get(result.lastInsertRowid) as any;
    await logAudit('synonym_created', 'admin', getClientIp(req), 'synonym', String(created.id), term);
    invalidateSearchMetadata();
    res.status(201).json({
        ...created,
        disambiguation_options: disambiguation_options,
        is_active: Boolean(created.is_active),
    });
}));
app.patch('/api/admin/synonyms/:id', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await db.prepare(`SELECT * FROM search_synonyms WHERE id = ?`).get(id) as any;
    if (!existing) {
        res.status(404).json({ error: 'المصطلح غير موجود.' });
        return;
    }
    const term = req.body?.term !== undefined ? String(req.body.term).trim().slice(0, 80) : existing.term;
    const target_type = req.body?.target_type !== undefined ? String(req.body.target_type) : existing.target_type;
    if (!term || !['brand', 'category', 'keyword', 'ambiguous'].includes(target_type)) {
        res.status(400).json({ error: 'بيانات المصطلح غير صالحة.' });
        return;
    }
    let canonical_value = req.body?.canonical_value !== undefined
        ? String(req.body.canonical_value).trim().slice(0, 120)
        : existing.canonical_value;
    if(isReservedSearchText(term)||isReservedSearchText(canonical_value)||isReservedSearchText(JSON.stringify(req.body?.disambiguation_options||existing.disambiguation_options_json||[]))){res.status(400).json({error:'بيانات المصطلح غير صالحة.'});return;}
    const category_id = req.body?.category_id !== undefined
        ? req.body.category_id
            ? Number(req.body.category_id)
            : null
        : existing.category_id;
    const is_active = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;
    const notes = req.body?.notes !== undefined ? String(req.body.notes).trim().slice(0, 240) : existing.notes;
    const disambiguation_options_json = req.body?.disambiguation_options !== undefined
        ? JSON.stringify(Array.isArray(req.body.disambiguation_options)
            ? req.body.disambiguation_options.slice(0, 10)
            : [])
        : existing.disambiguation_options_json;
    if (target_type === 'category' && category_id && !canonical_value) {
        const cat = await db.prepare(`SELECT slug FROM categories WHERE id = ?`).get(category_id) as any;
        if (cat)
            canonical_value = cat.slug;
    }
    await db.prepare(`
    UPDATE search_synonyms
    SET term = ?, normalized_term = ?, target_type = ?, canonical_value = ?,
        category_id = ?, disambiguation_options_json = ?, is_active = ?, notes = ?,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(term, normalizeArabicText(term), target_type, canonical_value, category_id, disambiguation_options_json, is_active, notes, id);
    await logAudit('synonym_updated', 'admin', getClientIp(req), 'synonym', String(id), term);
    invalidateSearchMetadata();
    const updated = await db
        .prepare(`SELECT s.*, c.name_ar as category_name, c.slug as category_slug
       FROM search_synonyms s LEFT JOIN categories c ON c.id = s.category_id WHERE s.id = ?`)
        .get(id) as any;
    let opts = [];
    try {
        opts = JSON.parse(updated.disambiguation_options_json || '[]');
    }
    catch {
        opts = [];
    }
    res.json({
        ...updated,
        disambiguation_options: opts,
        is_active: Boolean(updated.is_active),
    });
}));
app.delete('/api/admin/synonyms/:id', asyncRoute(requireAdmin), asyncRoute(async (req, res) => {
    const id = Number(req.params.id);
    await db.prepare(`DELETE FROM search_synonyms WHERE id = ?`).run(id);
    await logAudit('synonym_deleted', 'admin', getClientIp(req), 'synonym', String(id));
    invalidateSearchMetadata();
    res.json({ ok: true });
}));
// Public, script-free policy document: no session/database access on this route.
app.get(['/privacy','/privacy-policy','/privacy.html','/privacy-policy.html'], (_req,res)=>{
    res.setHeader('Cache-Control','public, max-age=0, must-revalidate');
    res.sendFile(path.resolve(IS_PRODUCTION?'dist':'public','privacy.html'));
});
// Reject unknown /api/* calls cleanly instead of falling through to SPA HTML

const enrollmentOriginAllowed=(req:Request)=>verifySameOrigin(req)&&req.get('X-Requested-With')==='Darajati-Client';
app.post('/api/device-enrollment/start',createRateLimit(5,15*60*1000),asyncRoute(async(req,res)=>{
 if(!enrollmentOriginAllowed(req)){res.status(403).json({error:'تعذّر المتابعة'});return;}
 const result=await startDeviceEnrollment(db,normalizeDigitsServer(String(req.body?.pin||'')),String(req.body?.token||''));
 if(!result){res.status(401).json({error:'تعذّر المتابعة'});return;}
 res.json(result);
}));
app.post('/api/device-enrollment/finish',createRateLimit(5,15*60*1000),asyncRoute(async(req,res)=>{
 if(!enrollmentOriginAllowed(req)){res.status(403).json({error:'تعذّر المتابعة'});return;}
 const ok=await finishDeviceEnrollment(db,String(req.body?.id||''),req.body?.response,String(req.body?.searchKey||''),String(req.body?.searchSignature||''));
 if(!ok){res.status(401).json({error:'تعذّر المتابعة'});return;}res.json({ok:true});
}));
app.post('/api/device-enrollment/test-start',createRateLimit(10,15*60*1000),asyncRoute(async(req,res)=>{
 if(!enrollmentOriginAllowed(req)){res.status(403).json({error:'تعذّر المتابعة'});return;}
 const candidate=String(req.body?.pin||'');if(!candidate||candidate.length>128){res.status(401).end();return;}
 const device=await authorizeSearchProof(db,candidate,req.body?.proof);
 const result=device&&await startDeviceLogin(db,normalizeDigitsServer(candidate),device);
 if(!result){res.status(401).json({error:'تعذّر المتابعة'});return;}res.json(result);
}));
app.post('/api/device-enrollment/test-finish',createRateLimit(10,15*60*1000),asyncRoute(async(req,res)=>{
 if(!enrollmentOriginAllowed(req)){res.status(403).json({error:'تعذّر المتابعة'});return;}
 const b=req.body;
 const result=await finishDeviceLogin(db,String(b?.id||''),b?.response,String(b?.proofKey||''),String(b?.proofSignature||''),getClientIp(req),String(req.headers['user-agent']||''),60_000,String(b?.deviceSignature||''));
 if(!result){res.status(401).json({error:'تعذّر المتابعة'});return;}
 // The bridge verifies WebAuthn but deliberately never issues an administrative cookie.
 await db.prepare('DELETE FROM admin_sessions WHERE token_hash=?').run(sha256(result.sid));
 console.info('Owner enrollment test: PIN, WebAuthn and approved browser proof verified');
 res.json({ok:true});
}));

app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'المسار غير موجود.' });
});
// Server-side guard on /admin page route: never disclose protected section to unauthorized callers
app.use('/admin', asyncRoute(async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    const session = await getAdminSession(req, res, { touchActivity: false });
    if (!session || session.role !== 'admin') {
        const acceptsHtml = (req.headers.accept || '').includes('text/html');
        if (req.method === 'GET' && acceptsHtml) {
            res.redirect(302, '/');
            return;
        }
        res.status(404).json({ error: 'المسار غير موجود.' });
        return;
    }
    next();
}));
// Global safe error handler (never leaks stack traces or DB internals)
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Server Error] Request failed; sensitive details suppressed');
    if (res.headersSent) return;
    if (err instanceof MediaStorageUnavailable) {
        res.setHeader('Cache-Control','no-store');
        res.setHeader('Retry-After','2');
        res.status(503).type('application/json').json({error:'تعذر تحميل الصورة مؤقتاً. أعد المحاولة.'});
        return;
    }
    if (err?.type === 'entity.parse.failed') {res.status(400).json({error:'JSON غير صالح.'});return;}
    if (err?.type === 'entity.too.large') {res.status(413).json({error:'حجم الطلب يتجاوز الحد المسموح.'});return;}
    if (res.headersSent)
        return;
    res.status(500).json({ error: 'حدث خطأ داخلي في الخادم، يرجى المحاولة لاحقاً.' });
});
async function startServer() {
    if (!IS_PRODUCTION) {
        const { createServer: createViteServer } = await import('vite');
        const vite = await createViteServer({
            server: { middlewareMode: true },
            appType: 'spa',
        });
        app.use(vite.middlewares);
    }
    else {
        const distDir = path.resolve(process.cwd(), 'dist');
        if (!fs.existsSync(path.join(distDir, 'index.html')))
            throw new Error('Run npm run build first.');
        app.use(express.static(distDir,{setHeaders(res,file){
            if(file.includes(path.sep+'assets'+path.sep)&&/-[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(path.basename(file)))res.setHeader('Cache-Control','public, max-age=31536000, immutable');
            if(file.endsWith('sw.js')||file.endsWith('manifest.webmanifest')||file.endsWith('index.html')||file.endsWith('app-release.json'))res.setHeader('Cache-Control','no-cache, max-age=0, must-revalidate');
            if(file.endsWith('sw.js'))res.setHeader('Service-Worker-Allowed','/');
        }}));
        app.get('*', (_req, res) => {
            res.setHeader('Cache-Control','no-cache, max-age=0, must-revalidate');
            res.sendFile(path.join(distDir, 'index.html'));
        });
    }
    const server = app.listen(PORT, process.env.NODE_ENV==='test'?'127.0.0.1':'0.0.0.0', () => {
        console.log(`Darajati server running on http://0.0.0.0:${PORT}`);
    });
    const shutdown = () => {
        server.close(async () => { await db.close(); process.exit(0); });
        setTimeout(() => process.exit(1), 10000).unref();
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
}
startServer().catch(() => { console.error('Server startup failed; sensitive details suppressed'); process.exit(1); });
