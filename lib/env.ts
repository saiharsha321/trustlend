import "server-only";
import { z } from "zod";

export function getDatabaseUrl() {
  const parsed = z.string().url().safeParse(process.env.DATABASE_URL);
  if (!parsed.success || !/^postgres(ql)?:$/.test(new URL(parsed.data).protocol)) {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL.");
  }
  return parsed.data;
}

export function getIdentitySecret() {
  return z.string().min(32, "IDENTITY_SECRET must be at least 32 characters").parse(process.env.IDENTITY_SECRET);
}

export function getPinataConfig() {
  const token = z.string().min(1).safeParse(process.env.PINATA_JWT);
  if (!token.success) throw new Error("PINATA_JWT is required for decentralized document storage.");
  const gateway = z.string().url().safeParse(process.env.PINATA_GATEWAY);
  if (!gateway.success) throw new Error("PINATA_GATEWAY must be a valid HTTPS URL.");
  const parsedGateway = new URL(gateway.data);
  if (parsedGateway.protocol !== "https:") throw new Error("PINATA_GATEWAY must use HTTPS.");
  return { token: token.data, gateway: parsedGateway.origin + parsedGateway.pathname.replace(/\/$/, "") };
}
