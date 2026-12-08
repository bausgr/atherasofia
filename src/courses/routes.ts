import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../db.js';
import { requireAdmin, requireAuth } from '../auth/middleware.js';
import { blankToUndefined, formError, idParam, isForeignKeyError, isNotFound, orderField } from '../lib/http.js';

/** Courses (μαθήματα) with their weekly hours, each in one class. */
export const coursesRouter = Router();
coursesRouter.use(requireAuth, requireAdmin);

const NOT_FOUND = 'Το μάθημα δεν βρέθηκε.';
const NO_CLASS = { error: 'Η τάξη δεν υπάρχει.', fields: { curriculumId: ['Επιλέξτε μια τάξη από τη λίστα.'] } };

const query = z.object({
  curriculumId: z.preprocess(blankToUndefined, idParam.optional()),
  search: z.string().trim().max(100).optional().transform((s) => s || undefined),
});

const fields = z.object({
  title: z.string().trim().min(1, 'Γράψτε τον τίτλο του μαθήματος.').max(120),
  curriculumId: z.preprocess(blankToUndefined, z.coerce.number('Επιλέξτε τάξη.').int().positive('Επιλέξτε τάξη.')),
  hours: z.preprocess(
    blankToUndefined,
    z.coerce.number('Γράψτε τις ώρες.').int('Οι ώρες πρέπει να είναι ακέραιος.').min(1, 'Τουλάχιστον 1 ώρα.').max(20, 'Έως 20 ώρες.'),
  ),
  order: orderField,
});
const updateSchema = fields.partial();

const select = {
  id: true,
  title: true,
  hours: true,
  order: true,
  curriculumId: true,
} satisfies Prisma.CourseSelect;

coursesRouter.get('/', async (req, res) => {
  const q = query.safeParse(req.query);
  if (!q.success) {
    res.status(400).json({ error: 'Μη έγκυρα φίλτρα.' });
    return;
  }
  const { curriculumId, search } = q.data;
  const items = await prisma.course.findMany({
    where: { curriculumId, ...(search && { title: { contains: search, mode: 'insensitive' } }) },
    select,
    orderBy: [{ curriculum: { order: 'asc' } }, { curriculumId: 'asc' }, { order: 'asc' }, { id: 'asc' }],
  });
  res.json({ items });
});

coursesRouter.post('/', async (req, res) => {
  const body = fields.safeParse(req.body);
  if (!body.success) {
    res.status(400).json(formError(body.error));
    return;
  }
  try {
    res.status(201).json(await prisma.course.create({ data: body.data, select }));
  } catch (err) {
    if (isForeignKeyError(err)) {
      res.status(400).json(NO_CLASS);
      return;
    }
    throw err;
  }
});

coursesRouter.patch('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const body = updateSchema.safeParse(req.body);
  if (!id.success || !body.success) {
    res.status(400).json(formError(body.success ? undefined : body.error));
    return;
  }
  try {
    res.json(await prisma.course.update({ where: { id: id.data }, data: body.data, select }));
  } catch (err) {
    if (isNotFound(err)) {
      res.status(404).json({ error: NOT_FOUND });
      return;
    }
    if (isForeignKeyError(err)) {
      res.status(400).json(NO_CLASS);
      return;
    }
    throw err;
  }
});

coursesRouter.delete('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: NOT_FOUND });
    return;
  }
  try {
    await prisma.course.delete({ where: { id: id.data } });
    res.status(204).end();
  } catch (err) {
    if (isNotFound(err)) {
      res.status(404).json({ error: NOT_FOUND });
      return;
    }
    throw err;
  }
});
