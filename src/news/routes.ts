import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../db.js';
import { requireAdmin, requireAuth } from '../auth/middleware.js';
import { blankToUndefined, formError, idParam, isNotFound } from '../lib/http.js';
import { sanitizeNewsHtml } from '../lib/sanitize.js';

/** News (νέα / ανακοινώσεις). The public page shows the latest three, only when any exist. */
export const newsRouter = Router();
newsRouter.use(requireAuth, requireAdmin);

const NOT_FOUND = 'Η ανακοίνωση δεν βρέθηκε.';

const fields = z.object({
  title: z.string().trim().min(1, 'Γράψτε τον τίτλο της ανακοίνωσης.').max(200),
  // Editor HTML; sanitised before it is stored, and must still have text afterwards.
  html: z
    .string()
    .max(50_000, 'Το κείμενο είναι πολύ μεγάλο.')
    .transform(sanitizeNewsHtml)
    .refine((html) => html.replace(/<[^>]*>/g, '').trim().length > 0, 'Γράψτε το κείμενο της ανακοίνωσης.'),
  publishedAt: z.preprocess(blankToUndefined, z.coerce.date('Μη έγκυρη ημερομηνία.')),
});
const createSchema = fields.extend({ publishedAt: fields.shape.publishedAt.optional() });
const updateSchema = fields.partial();

const listSelect = { id: true, title: true, publishedAt: true } satisfies Prisma.NewsSelect;
const select = { ...listSelect, html: true } satisfies Prisma.NewsSelect;

newsRouter.get('/', async (_req, res) => {
  res.json({ items: await prisma.news.findMany({ select: listSelect, orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }] }) });
});

newsRouter.get('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const item = id.success ? await prisma.news.findUnique({ where: { id: id.data }, select }) : null;
  if (!item) {
    res.status(404).json({ error: NOT_FOUND });
    return;
  }
  res.json(item);
});

newsRouter.post('/', async (req, res) => {
  const body = createSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json(formError(body.error));
    return;
  }
  res.status(201).json(await prisma.news.create({ data: body.data, select }));
});

newsRouter.patch('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const body = updateSchema.safeParse(req.body);
  if (!id.success || !body.success) {
    res.status(400).json(formError(body.success ? undefined : body.error));
    return;
  }
  try {
    res.json(await prisma.news.update({ where: { id: id.data }, data: body.data, select }));
  } catch (err) {
    if (isNotFound(err)) {
      res.status(404).json({ error: NOT_FOUND });
      return;
    }
    throw err;
  }
});

newsRouter.delete('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: NOT_FOUND });
    return;
  }
  try {
    await prisma.news.delete({ where: { id: id.data } });
    res.status(204).end();
  } catch (err) {
    if (isNotFound(err)) {
      res.status(404).json({ error: NOT_FOUND });
      return;
    }
    throw err;
  }
});
