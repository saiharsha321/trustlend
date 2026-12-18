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

export function getMfaEncryptionKey() {
  const encoded = z.string().min(1, "MFA_ENCRYPTION_KEY is required").parse(process.env.MFA_ENCRYPTION_KEY);
  const key =
    /^[a-fA-F0-9]{64}$/.test(encoded)
      ? Buffer.from(encoded, "hex")
      : Buffer.from(encoded, "base64");
  if (key.byteLength !== 32) {
    throw new Error("MFA_ENCRYPTION_KEY must be 32 random bytes encoded as hex or base64.");
  }
  return key;
}

export function getGoogleOAuthConfig() {
  const clientId = z.string().min(1, "GOOGLE_CLIENT_ID is required").parse(process.env.GOOGLE_CLIENT_ID);
  const clientSecret = z.string().min(1, "GOOGLE_CLIENT_SECRET is required").parse(process.env.GOOGLE_CLIENT_SECRET);
  const appUrl = z.string().url("APP_URL must be an absolute URL").parse(process.env.APP_URL);
  const parsedUrl = new URL(appUrl);
  const localHost = parsedUrl.hostname === "localhost" || parsedUrl.hostname === "127.0.0.1";
  if (parsedUrl.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && localHost && parsedUrl.protocol === "http:")) {
    throw new Error("APP_URL must use HTTPS outside localhost development.");
  }
  if (parsedUrl.pathname !== "/" || parsedUrl.search || parsedUrl.hash) {
    throw new Error("APP_URL must contain only the application origin.");
  }
  return { clientId, clientSecret, appUrl: parsedUrl.origin };
}

export function getSmtpConfig() {
  const host = z.string().min(1, "SMTP_HOST is required").parse(process.env.SMTP_HOST);
  const port = z.coerce.number().int().min(1).max(65535).parse(process.env.SMTP_PORT ?? "587");
  const user = z.string().min(1, "SMTP_USER or SMTP_USERNAME is required").parse(process.env.SMTP_USER || process.env.SMTP_USERNAME);
  const pass = z.string().min(1, "SMTP_PASS or SMTP_PASSWORD is required").parse(process.env.SMTP_PASS || process.env.SMTP_PASSWORD);
  const rawFrom =
    process.env.SMTP_FROM ||
    (process.env.SMTP_FROM_EMAIL
      ? process.env.SMTP_FROM_NAME
        ? `${process.env.SMTP_FROM_NAME} <${process.env.SMTP_FROM_EMAIL}>`
        : process.env.SMTP_FROM_EMAIL
      : user);
  const from = z.string().min(3, "SMTP_FROM or SMTP_FROM_EMAIL is required").parse(rawFrom);
  return { host, port, secure: port === 465, user, pass, from };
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
