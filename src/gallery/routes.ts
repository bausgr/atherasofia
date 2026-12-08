import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../db.js';
import { requireAdmin, requireAuth } from '../auth/middleware.js';
import { formError, idParam, isNotFound, orderField } from '../lib/http.js';
import { removeFile, requireUploads, singleFile, storeFile } from '../lib/upload.js';

/** Photos of the «Οι χώροι μας» section, in display order. */
export const galleryRouter = Router();
galleryRouter.use(requireAuth, requireAdmin);

const NOT_FOUND = 'Η φωτογραφία δεν βρέθηκε.';
export const DEFAULT_ALT = 'Χώροι του φροντιστηρίου Αθέρα Σοφία';

const fields = z.object({
  alt: z.string().trim().min(1, 'Γράψτε τι δείχνει η φωτογραφία.').max(200),
  order: orderField,
});
// Upload: both optional (the alt defaults to a generic description; the photo goes last).
const uploadSchema = fields.partial();
const updateSchema = fields.partial();

const select = { id: true, alt: true, imageUrl: true, order: true } satisfies Prisma.GalleryImageSelect;

galleryRouter.get('/', async (_req, res) => {
  res.json({ items: await prisma.galleryImage.findMany({ select, orderBy: [{ order: 'asc' }, { id: 'asc' }] }) });
});

/** Uploads one photo (multipart: "file", optional "alt" and "order"). */
galleryRouter.post('/', requireUploads, singleFile('image'), async (req, res) => {
  const body = uploadSchema.safeParse(req.body ?? {});
  if (!body.success) {
    res.status(400).json(formError(body.error));
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'Επιλέξτε μια φωτογραφία.' });
    return;
  }
  const last = await prisma.galleryImage.aggregate({ _max: { order: true } });
  const imageUrl = await storeFile('gallery', req.file, 'image');
  const image = await prisma.galleryImage.create({
    data: { alt: body.data.alt ?? DEFAULT_ALT, order: body.data.order ?? (last._max.order ?? 0) + 1, imageUrl },
    select,
  });
  res.status(201).json(image);
});

galleryRouter.patch('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const body = updateSchema.safeParse(req.body);
  if (!id.success || !body.success) {
    res.status(400).json(formError(body.success ? undefined : body.error));
    return;
  }
  try {
    res.json(await prisma.galleryImage.update({ where: { id: id.data }, data: body.data, select }));
  } catch (err) {
    if (isNotFound(err)) {
      res.status(404).json({ error: NOT_FOUND });
      return;
    }
    throw err;
  }
});

galleryRouter.delete('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: NOT_FOUND });
    return;
  }
  try {
    const deleted = await prisma.galleryImage.delete({ where: { id: id.data }, select });
    await removeFile(deleted.imageUrl);
    res.status(204).end();
  } catch (err) {
    if (isNotFound(err)) {
      res.status(404).json({ error: NOT_FOUND });
      return;
    }
    throw err;
  }
});
