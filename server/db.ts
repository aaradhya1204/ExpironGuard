import "dotenv/config";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool as NeonPool } from "@neondatabase/serverless";
import pg from "pg";
import * as schema from "@shared/schema";

const databaseUrl = process.env.DATABASE_URL?.trim();

let dbInstance: ReturnType<typeof drizzleNeon<typeof schema>> | ReturnType<typeof drizzlePg<typeof schema>> | null = null;
let pgPoolInstance: pg.Pool | null = null;
let isPostgres = false;

if (databaseUrl) {
  isPostgres = true;
  if (databaseUrl.includes("neon.tech") || databaseUrl.startsWith("wss://")) {
    const neonPool = new NeonPool({ connectionString: databaseUrl });
    dbInstance = drizzleNeon(neonPool, { schema });
  } else {
    pgPoolInstance = new pg.Pool({ connectionString: databaseUrl });
    dbInstance = drizzlePg(pgPoolInstance, { schema });
  }
} else {
  console.warn(
    "[ExpironGuard v2] DATABASE_URL not set — running with temporary in-memory demo storage. Add DATABASE_URL in .env for PostgreSQL persistence."
  );
}

export const db = dbInstance;
export const pgPool = pgPoolInstance;
export const hasDatabase = isPostgres;
