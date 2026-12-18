import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";
import { getDatabaseUrl } from "@/lib/env";

function createDatabase() {
  const client = postgres(getDatabaseUrl(), {
    prepare: false,
    max: 1,
    connect_timeout: 10,
  });
  return drizzle(client, { schema });
}

let database: ReturnType<typeof createDatabase> | undefined;

export function getDb() {
  if (!database) {
    database = createDatabase();
  }
  return database;
}
