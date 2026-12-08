import { Router } from 'express';
import { prisma } from '../db.js';
import { requireAdmin, requireAuth } from '../auth/middleware.js';
import { attentionItems } from './attention.js';

export const statsRouter = Router();
statsRouter.use(requireAuth, requireAdmin);

/** Everything the dashboard shows, in one request. */
statsRouter.get('/dashboard', async (_req, res) => {
  const [courses, gallery, news, curricula, services, latestNews] = await Promise.all([
    prisma.course.count(),
    prisma.galleryImage.count(),
    prisma.news.count(),
    prisma.curriculum.findMany({
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      select: { id: true, title: true, subtitle: true, courses: { select: { hours: true } } },
    }),
    prisma.service.findMany({ orderBy: [{ order: 'asc' }, { id: 'asc' }], select: { title: true, fileUrl: true } }),
    prisma.news.findMany({ orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }], take: 3, select: { id: true, title: true, publishedAt: true } }),
  ]);

  const classes = curricula.map((c) => ({
    id: c.id,
    label: c.subtitle ? `${c.title} · ${c.subtitle}` : c.title,
    courses: c.courses.length,
    hours: c.courses.reduce((sum, x) => sum + x.hours, 0),
  }));

  res.json({
    counts: { curricula: curricula.length, courses, services: services.length, gallery, news },
    hoursPerClass: classes.map(({ id, label, hours }) => ({ id, label, hours })),
    latestNews,
    attention: attentionItems(services, classes),
  });
});
