import { execSync } from 'node:child_process';

// On Vercel, automatically sync the Prisma schema to the connected Neon PostgreSQL database
// during build when DATABASE_URL is configured.
if (process.env.VERCEL && process.env.DATABASE_URL?.startsWith('postgres')) {
  console.log('[vercel-db-push] Syncing Prisma schema to PostgreSQL...');
  const syncUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  execSync('npx prisma db push --skip-generate', {
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: syncUrl,
    },
  });
} else {
  console.log('[vercel-db-push] Skipping remote db push (not running on Vercel Postgres).');
}
