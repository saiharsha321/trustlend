import { describe, expect, it } from "vitest";
import {
  decryptTotpSecret,
  encodeBase32,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotp,
  hashRecoveryCode,
  verifyTotp,
} from "@/lib/auth/totp";

describe("TOTP and MFA secret helpers", () => {
  it("matches the RFC 6238 SHA-1 test vector", () => {
    const secret = encodeBase32(Buffer.from("12345678901234567890"));
    expect(generateTotp(secret, 59_000, 8)).toBe("94287082");
  });

  it("accepts only current-window six-digit codes", () => {
    const secret = encodeBase32(Buffer.from("trustlend-test-secret"));
    const now = 1_798_000_000_000;
    const code = generateTotp(secret, now);
    expect(verifyTotp(secret, code, now)).toBe(true);
    expect(verifyTotp(secret, "not-a-code", now)).toBe(false);
    expect(verifyTotp(secret, "000000", now, 0)).toBe(false);
  });

  it("encrypts TOTP secrets with authenticated encryption", () => {
    const key = Buffer.alloc(32, 7);
    const secret = encodeBase32(Buffer.from("secret"));
    const ciphertext = encryptTotpSecret(secret, key);
    expect(decryptTotpSecret(ciphertext, key)).toBe(secret);
    expect(() => decryptTotpSecret(ciphertext, Buffer.alloc(32, 8))).toThrow();
  });

  it("generates one-use recovery code material and hashes formatted input consistently", () => {
    const [code] = generateRecoveryCodes(1);
    expect(code).toMatch(/^[A-F0-9]{4}(?:-[A-F0-9]{4}){3}$/);
    expect(hashRecoveryCode(code)).toBe(hashRecoveryCode(code.replace(/-/g, "").toLowerCase()));
    expect(hashRecoveryCode("incorrect")).toBeNull();
  });
});
