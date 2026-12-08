import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

// Runtime uses the pooled URL. The Prisma Postgres Vercel integration sets DATABASE_URL_POOLED (pooled)
// and DATABASE_URL (direct); locally only DATABASE_URL is set and it is a direct connection.
const connectionString = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
}

export const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
