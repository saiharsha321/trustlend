import { loadEnvConfig } from "@next/env";
import { hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { SignJWT } from "jose";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { users } from "../db/schema";

loadEnvConfig(process.cwd());

function createDatabase(connectionString: string) {
  const client = postgres(connectionString, {
    prepare: false,
    max: 1,
    connect_timeout: 10,
  });
  return { client, database: drizzle(client) };
}

type StaffDatabase = ReturnType<typeof createDatabase>["database"];

async function seedStaffAccount(
  database: StaffDatabase,
  identitySecret: string,
  role: "admin" | "auditor",
  email?: string,
  password?: string,
) {
  if (!email && !password) return false;
  if (!email || !password || password.length < 12) {
    throw new Error(`${role.toUpperCase()}_EMAIL and a ${role.toUpperCase()}_PASSWORD of at least 12 characters are both required.`);
  }
  const normalizedEmail = email.toLowerCase();
  const [existing] = await database
    .select({ id: users.id, did: users.did, role: users.role })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);
  if (existing && existing.role !== role) {
    throw new Error(`${role.toUpperCase()}_EMAIL is already assigned to a different role.`);
  }
  const id = existing?.id ?? randomUUID();
  const fullName = role === "admin" ? "TrustLend Administrator" : "TrustLend Auditor";
  const did = existing?.did ?? `did:trustlend:${randomUUID()}`;
  const credential = await new SignJWT({
    did,
    name: fullName,
    role,
    issuedAt: new Date().toISOString(),
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("TrustLend Demo Issuer")
    .setSubject(id)
    .setIssuedAt()
    .setExpirationTime("10y")
    .sign(new TextEncoder().encode(identitySecret));

  const passwordHash = await hash(password, 12);
  if (existing) {
    await database
      .update(users)
      .set({ fullName, passwordHash, identityCredential: credential, isActive: true })
      .where(eq(users.id, id));
  } else {
    await database.insert(users).values({
      id,
      fullName,
      email: normalizedEmail,
      passwordHash,
      role,
      did,
      identityCredential: credential,
      isActive: true,
    });
  }

  console.log(`Provisioned ${role} account using the configured staff credentials.`);
  return true;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  const identitySecret = process.env.IDENTITY_SECRET;
  if (!databaseUrl || !identitySecret || identitySecret.length < 32) {
    throw new Error("Set DATABASE_URL and a 32+ character IDENTITY_SECRET before seeding.");
  }
  const { client, database } = createDatabase(databaseUrl);
  try {
    const configured = await seedStaffAccount(database, identitySecret, "admin", process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
    const auditor = await seedStaffAccount(database, identitySecret, "auditor", process.env.AUDITOR_EMAIL, process.env.AUDITOR_PASSWORD);
    if (!configured && !auditor) {
      throw new Error("Set ADMIN_EMAIL/ADMIN_PASSWORD or AUDITOR_EMAIL/AUDITOR_PASSWORD to provision a staff account.");
    }
  } finally {
    await client.end();
  }
}

main().catch(() => {
  console.error("Staff seeding failed. Check database connectivity and staff environment values.");
  process.exitCode = 1;
});
