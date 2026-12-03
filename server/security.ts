import type { RequestHandler } from 'express';
import sharp from 'sharp';
import fs from 'node:fs/promises';
// Fixed windows; deny new identities at capacity rather than evicting active limits.
export function createRateLimit(max: number, windowMs: number, capacity = 10000): RequestHandler {
    const entries = new Map<string, {
        count: number;
        expires: number;
    }>();
    let sweepAt = 0;
    return (req, res, next) => {
        const now = Date.now();
        if (now >= sweepAt) {
            for (const [key, value] of entries)
                if (value.expires <= now)
                    entries.delete(key);
            sweepAt = now + 30000;
        }
        const key = req.ip || req.socket.remoteAddress || 'unknown';
        let entry = entries.get(key);
        if (!entry || entry.expires <= now) {
            if (!entry && entries.size >= capacity) {
                res.setHeader('Retry-After', '30');
                res.status(429).json({ error: 'طلبات كثيرة. حاول لاحقاً.' });
                return;
            }
            entry = { count: 0, expires: now + windowMs };
            entries.set(key, entry);
        }
        if (entry.count >= max) {
            res.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.expires - now) / 1000))));
            res.status(429).json({ error: 'طلبات كثيرة. حاول لاحقاً.' });
            return;
        }
        entry.count++;
        next();
    };
}
export const securityHeaders: RequestHandler = (req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    const production = process.env.NODE_ENV === 'production' || process.argv.includes('--production');
    if (production)
        res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob:; font-src 'self' https://fonts.gstatic.com; connect-src 'self' https:; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
    if (req.secure && process.env.NODE_ENV === 'production')
        res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
};
export async function normalizeUploadedImage(file: {
    path: string;
    mimetype: string;
    filename: string;
}): Promise<boolean> {
    try {
        const accepted: Record<string, string> = { 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' };
        const format = accepted[file.mimetype];
        if (!format)
            return false;
        const input = await fs.readFile(file.path);
        const image = sharp(input, { limitInputPixels: 40000000, failOn: 'warning', animated: false });
        const metadata = await image.metadata();
        if (metadata.format !== format || !metadata.width || !metadata.height || (metadata.pages || 1) > 1)
            return false;
        const ext = file.filename.toLowerCase().split('.').pop();
        if (!(format === 'jpeg' ? ['jpg', 'jpeg'] : [format]).includes(ext || ''))
            return false;
        // Decode and rewrite every accepted image: remove metadata and trailing polyglot bytes.
        const output = await image.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).toFormat(format as 'jpeg' | 'png' | 'webp', {quality:84}).toBuffer();
        if (output.length > 8 * 1024 * 1024)
            return false;
        await fs.writeFile(file.path, output, { mode: 0o640 });
        return true;
    }
    catch {
        return false;
    }
}
