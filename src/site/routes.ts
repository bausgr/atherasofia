import { Router } from 'express';
import { prisma } from '../db.js';
import { pageData } from './view-model.js';

/** The public one-page site, rendered on the server from the database. */
export const siteRouter = Router();

siteRouter.get('/', async (_req, res) => {
  const byOrder = [{ order: 'asc' as const }, { id: 'asc' as const }];
  const [curricula, services, gallery, news] = await Promise.all([
    prisma.curriculum.findMany({
      orderBy: byOrder,
      select: { id: true, title: true, subtitle: true, courses: { orderBy: byOrder, select: { title: true, hours: true } } },
    }),
    prisma.service.findMany({ orderBy: byOrder, select: { id: true, title: true, fileUrl: true } }),
    prisma.galleryImage.findMany({ orderBy: byOrder, select: { id: true, alt: true, imageUrl: true } }),
    // News dated in the future waits until its date.
    prisma.news.findMany({ where: { publishedAt: { lte: new Date() } }, orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }], take: 3 }),
  ]);
  res.render('index', pageData({ curricula, services, gallery, news }));
});
