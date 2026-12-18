import { createCipheriv, createDecipheriv, createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function encodeBase32(bytes: Uint8Array) {
  let buffer = 0;
  let bits = 0;
  let output = "";
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += BASE32_ALPHABET[(buffer >> bits) & 31];
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) output += BASE32_ALPHABET[(buffer << (5 - bits)) & 31];
  return output;
}

function decodeBase32(secret: string) {
  const normalized = secret.replace(/=+$/, "").toUpperCase();
  if (!normalized || !/^[A-Z2-7]+$/.test(normalized)) throw new Error("Invalid TOTP secret.");
  let buffer = 0;
  let bits = 0;
  const output: number[] = [];
  for (const char of normalized) {
    buffer = (buffer << 5) | BASE32_ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      output.push((buffer >> bits) & 255);
      buffer &= (1 << bits) - 1;
    }
  }
  return Buffer.from(output);
}

export function generateTotp(secret: string, timeMs = Date.now(), digits = 6) {
  if (!Number.isInteger(digits) || digits < 6 || digits > 8) throw new Error("Unsupported TOTP digit count.");
  const counter = BigInt(Math.floor(timeMs / 30_000));
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(counter);
  const digest = createHmac("sha1", decodeBase32(secret)).update(counterBytes).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % (10 ** digits)).padStart(digits, "0");
}

export function verifyTotp(secret: string, code: string, timeMs = Date.now(), window = 1) {
  if (!/^\d{6}$/.test(code)) return false;
  const submitted = Buffer.from(code);
  for (let offset = -window; offset <= window; offset += 1) {
    const candidateTime = timeMs + offset * 30_000;
    if (candidateTime < 0) continue;
    const expected = Buffer.from(generateTotp(secret, candidateTime));
    if (timingSafeEqual(expected, submitted)) return true;
  }
  return false;
}

export function encryptTotpSecret(secret: string, encryptionKey: Uint8Array) {
  if (encryptionKey.byteLength !== 32) throw new Error("MFA_ENCRYPTION_KEY must decode to 32 bytes.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

export function decryptTotpSecret(ciphertext: string, encryptionKey: Uint8Array) {
  if (encryptionKey.byteLength !== 32) throw new Error("MFA_ENCRYPTION_KEY must decode to 32 bytes.");
  const [iv, tag, encrypted, ...extra] = ciphertext.split(".");
  if (!iv || !tag || !encrypted || extra.length > 0) throw new Error("Stored MFA secret is malformed.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, "base64url")), decipher.final()]).toString("utf8");
}

export function generateRecoveryCodes(count = 10) {
  return Array.from({ length: count }, () => {
    const code = randomBytes(8).toString("hex").toUpperCase();
    return `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}-${code.slice(12)}`;
  });
}

export function hashRecoveryCode(code: string) {
  const normalized = code.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-F0-9]{16}$/.test(normalized)) return null;
  return createHash("sha256").update(normalized).digest("hex");
}
