import { defineConfig } from 'drizzle-kit';
/**
 * Generate PostgreSQL migrations from the game schema. Run Drizzle Kit from the repository root so
 * both paths resolve.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './packages/db/schema.ts',
  out: './packages/db/migrations',
});
