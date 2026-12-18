import crypto from 'node:crypto';
import { del, put } from '@vercel/blob';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import multer from 'multer';

/** Uploads stay under Vercel's 4.5 MB request body limit, with room for the multipart overhead. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export type UploadKind = 'image' | 'pdf';

const TYPES: Record<UploadKind, Record<string, string>> = {
  image: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' },
  pdf: { 'application/pdf': 'pdf' },
};

const TYPE_MESSAGE: Record<UploadKind, string> = {
  image: 'Επιτρέπονται μόνο φωτογραφίες JPG, PNG ή WebP.',
  pdf: 'Επιτρέπονται μόνο αρχεία PDF.',
};

/**
 * Checks the file's first bytes, so a renamed file can't pass as an image or PDF just by its
 * Content-Type. Returns the matching MIME type, or null.
 */
export function sniffType(buffer: Buffer, kind: UploadKind): string | null {
  if (kind === 'pdf') return buffer.subarray(0, 5).toString('latin1') === '%PDF-' ? 'application/pdf' : null;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

class UploadTypeError extends Error {}

function uploader(kind: UploadKind) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 10 },
    fileFilter: (_req, file, cb) => {
      if (file.mimetype in TYPES[kind]) cb(null, true);
      else cb(new UploadTypeError(TYPE_MESSAGE[kind]));
    },
  }).single('file');
}

/**
 * Parses a multipart body with one optional file in the field "file" (≤4 MB, of the given kind) into
 * req.file and the text fields into req.body. Answers 413/415/400 itself; the content is checked too.
 */
export function singleFile(kind: UploadKind): RequestHandler {
  const parse = uploader(kind);
  return (req: Request, res: Response, next: NextFunction) => {
    parse(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') res.status(413).json({ error: 'Το αρχείο ξεπερνά τα 4 MB.' });
        else res.status(400).json({ error: 'Στείλτε ένα αρχείο στο πεδίο «file».' });
        return;
      }
      if (err instanceof UploadTypeError) {
        res.status(415).json({ error: err.message });
        return;
      }
      if (err) return next(err);
      if (req.file && !sniffType(req.file.buffer, kind)) {
        res.status(415).json({ error: TYPE_MESSAGE[kind] });
        return;
      }
      next();
    });
  };
}

/** Blob works with a read-write token (local use) or, on Vercel, with the store id plus the platform's OIDC sign-in. */
export function uploadsConfigured(env: NodeJS.ProcessEnv = process.env) {
  return Boolean(env.BLOB_READ_WRITE_TOKEN || env.BLOB_STORE_ID);
}

/** Stores the file in Vercel Blob under a random name and returns its public URL. */
export async function storeFile(folder: 'gallery' | 'services', file: Express.Multer.File, kind: UploadKind) {
  const contentType = sniffType(file.buffer, kind)!;
  const ext = TYPES[kind][contentType]!;
  const blob = await put(`${folder}/${crypto.randomUUID()}.${ext}`, file.buffer, {
    access: 'public',
    contentType,
    addRandomSuffix: false,
  });
  return blob.url;
}

/** True for files this app stored in Vercel Blob (legacy /legacy/... files ship with the site). */
export function isBlobUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && hostname.endsWith('.public.blob.vercel-storage.com');
  } catch {
    return false;
  }
}

/** Deletes a stored file; failures are logged, not thrown, so the row change still succeeds. */
export async function removeFile(url: string | null | undefined) {
  if (!isBlobUrl(url)) return;
  try {
    await del(url);
  } catch (err) {
    console.error('Could not delete blob', url, err);
  }
}

/** Express handler answering 503 when Blob is not configured (no token in this environment). */
export function requireUploads(_req: Request, res: Response, next: NextFunction) {
  if (!uploadsConfigured()) {
    res.status(503).json({ error: 'Η αποθήκευση αρχείων δεν έχει ρυθμιστεί (BLOB_STORE_ID ή BLOB_READ_WRITE_TOKEN).' });
    return;
  }
  next();
}
