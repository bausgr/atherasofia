import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Migrations use the direct (non-pooled) URL: DIRECT_URL locally, and on Vercel the Prisma Postgres
// integration's DATABASE_URL (which is the direct connection there; the pooled one is DATABASE_URL_POOLED).
// Read with process.env (not env()) so `prisma generate` also works before .env exists,
// e.g. during `npm install`; migrate/seed still fail clearly without it.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DIRECT_URL || process.env.DATABASE_URL,
  },
});
