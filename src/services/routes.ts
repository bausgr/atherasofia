import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../db.js';
import { requireAdmin, requireAuth } from '../auth/middleware.js';
import { formError, idParam, isNotFound, orderField } from '../lib/http.js';
import { removeFile, requireUploads, singleFile, storeFile } from '../lib/upload.js';

/** Educational services (εκπαιδευτικές υπηρεσίες), each optionally with an information PDF. */
export const servicesRouter = Router();
servicesRouter.use(requireAuth, requireAdmin);

const NOT_FOUND = 'Η υπηρεσία δεν βρέθηκε.';

const fields = z.object({
  title: z.string().trim().min(1, 'Γράψτε τον τίτλο της υπηρεσίας.').max(160),
  order: orderField,
});
const updateSchema = fields.partial();

const select = { id: true, title: true, fileUrl: true, order: true } satisfies Prisma.ServiceSelect;

servicesRouter.get('/', async (_req, res) => {
  res.json({ items: await prisma.service.findMany({ select, orderBy: [{ order: 'asc' }, { id: 'asc' }] }) });
});

servicesRouter.post('/', async (req, res) => {
  const body = fields.safeParse(req.body);
  if (!body.success) {
    res.status(400).json(formError(body.error));
    return;
  }
  res.status(201).json(await prisma.service.create({ data: body.data, select }));
});

servicesRouter.patch('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const body = updateSchema.safeParse(req.body);
  if (!id.success || !body.success) {
    res.status(400).json(formError(body.success ? undefined : body.error));
    return;
  }
  try {
    res.json(await prisma.service.update({ where: { id: id.data }, data: body.data, select }));
  } catch (err) {
    if (isNotFound(err)) {
      res.status(404).json({ error: NOT_FOUND });
      return;
    }
    throw err;
  }
});

/** Attaches or replaces the PDF (multipart, field "file"). The previous Blob file is deleted. */
servicesRouter.put('/:id/file', requireUploads, singleFile('pdf'), async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const current = id.success ? await prisma.service.findUnique({ where: { id: id.data }, select }) : null;
  if (!current) {
    res.status(404).json({ error: NOT_FOUND });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'Επιλέξτε ένα αρχείο PDF.' });
    return;
  }
  const fileUrl = await storeFile('services', req.file, 'pdf');
  const service = await prisma.service.update({ where: { id: current.id }, data: { fileUrl }, select });
  await removeFile(current.fileUrl);
  res.json(service);
});

/** Removes the PDF from the service (and from Blob storage). */
servicesRouter.delete('/:id/file', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const current = id.success ? await prisma.service.findUnique({ where: { id: id.data }, select }) : null;
  if (!current) {
    res.status(404).json({ error: NOT_FOUND });
    return;
  }
  const service = await prisma.service.update({ where: { id: current.id }, data: { fileUrl: null }, select });
  await removeFile(current.fileUrl);
  res.json(service);
});

servicesRouter.delete('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: NOT_FOUND });
    return;
  }
  try {
    const deleted = await prisma.service.delete({ where: { id: id.data }, select });
    await removeFile(deleted.fileUrl);
    res.status(204).end();
  } catch (err) {
    if (isNotFound(err)) {
      res.status(404).json({ error: NOT_FOUND });
      return;
    }
    throw err;
  }
});
