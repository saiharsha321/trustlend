import "server-only";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";
import { getDatabaseUrl } from "@/lib/env";

function createDatabase() {
  const client = postgres(getDatabaseUrl(), {
    prepare: false,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 15,
  });
  return drizzle(client, { schema });
}

const globalForDb = globalThis as unknown as {
  trustlendDb?: ReturnType<typeof createDatabase>;
};

export function getDb() {
  if (!globalForDb.trustlendDb) {
    globalForDb.trustlendDb = createDatabase();
  }
  return globalForDb.trustlendDb;
}
