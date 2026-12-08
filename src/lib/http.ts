import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';

/** Prisma: unique constraint violated (e.g. duplicate email or SKU). */
export function isUniqueError(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

/** Prisma: record to update/delete does not exist. */
export function isNotFound(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025';
}

/** For z.preprocess: treat '' / null as missing so z.coerce.number() doesn't turn it into 0. */
export const blankToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v);

/** Route param `:id` → positive integer. */
export const idParam = z.coerce.number().int().positive();

/** Common list query: ?search=&page=&pageSize= (entity routers extend it with their filters). */
export const listQuery = z.object({
  search: z.string().trim().max(100).optional().transform((s) => s || undefined),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export function pageInfo(total: number, page: number, pageSize: number) {
  return { total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Prisma: foreign key does not exist (e.g. a course pointing at a deleted class). */
export function isForeignKeyError(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003';
}

export const FORM_ERROR = 'Ελέγξτε τα πεδία της φόρμας.';

/** Body for a 400 caused by a failed Zod parse: a summary plus the message per field. */
export function formError(error?: z.ZodError) {
  return { error: FORM_ERROR, fields: error ? z.flattenError(error).fieldErrors : undefined };
}

/** Display order: a whole number 1-999 (form fields arrive as strings; blank means "not given"). */
export const orderField = z.preprocess(
  blankToUndefined,
  z.coerce.number('Γράψτε τη σειρά εμφάνισης.').int('Η σειρά πρέπει να είναι ακέραιος.').min(1, 'Η σειρά ξεκινά από το 1.').max(999),
);
