import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import { prisma } from '../db.js';
import { requireAdmin, requireAuth } from '../auth/middleware.js';
import { formError, idParam, isNotFound, orderField } from '../lib/http.js';

/** Classes (τάξεις): each holds the courses of one programme of study. */
export const curriculaRouter = Router();
curriculaRouter.use(requireAuth, requireAdmin);

const NOT_FOUND = 'Η τάξη δεν βρέθηκε.';

const fields = z.object({
  title: z.string().trim().min(1, 'Γράψτε τον τίτλο της τάξης.').max(120),
  // Blank clears it: e.g. "Ομάδα Θετικών Σπουδών" under "Γ΄ Λυκείου".
  subtitle: z.string().trim().max(120).nullable().transform((s) => s || null),
  order: orderField,
});
const createSchema = fields.extend({ subtitle: fields.shape.subtitle.optional() });
const updateSchema = fields.partial();

const select = {
  id: true,
  title: true,
  subtitle: true,
  order: true,
  _count: { select: { courses: true } },
} satisfies Prisma.CurriculumSelect;

curriculaRouter.get('/', async (_req, res) => {
  const [items, hours] = await Promise.all([
    prisma.curriculum.findMany({ select, orderBy: [{ order: 'asc' }, { id: 'asc' }] }),
    prisma.course.groupBy({ by: ['curriculumId'], _sum: { hours: true } }),
  ]);
  const hoursById = new Map(hours.map((h) => [h.curriculumId, h._sum.hours ?? 0]));
  res.json({ items: items.map((c) => ({ ...c, hours: hoursById.get(c.id) ?? 0 })) });
});

curriculaRouter.post('/', async (req, res) => {
  const body = createSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json(formError(body.error));
    return;
  }
  res.status(201).json(await prisma.curriculum.create({ data: body.data, select }));
});

curriculaRouter.patch('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  const body = updateSchema.safeParse(req.body);
  if (!id.success || !body.success) {
    res.status(400).json(formError(body.success ? undefined : body.error));
    return;
  }
  try {
    res.json(await prisma.curriculum.update({ where: { id: id.data }, data: body.data, select }));
  } catch (err) {
    if (isNotFound(err)) {
      res.status(404).json({ error: NOT_FOUND });
      return;
    }
    throw err;
  }
});

curriculaRouter.delete('/:id', async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) {
    res.status(404).json({ error: NOT_FOUND });
    return;
  }
  // Courses reference their class (onDelete: Restrict): say so instead of failing on the constraint.
  const courses = await prisma.course.count({ where: { curriculumId: id.data } });
  if (courses > 0) {
    res.status(409).json({ error: `Η τάξη έχει ${courses} μαθήματα. Διαγράψτε ή μετακινήστε τα πρώτα.` });
    return;
  }
  try {
    await prisma.curriculum.delete({ where: { id: id.data } });
    res.status(204).end();
  } catch (err) {
    if (isNotFound(err)) {
      res.status(404).json({ error: NOT_FOUND });
      return;
    }
    throw err;
  }
});
