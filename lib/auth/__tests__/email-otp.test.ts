import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  generateSixDigitOtp,
  hashEmailOtp,
  timingSafeHashEquals,
} from "@/lib/auth/email-otp";

describe("email OTP helpers", () => {
  it("generates a 6-digit numeric OTP", () => {
    const code = generateSixDigitOtp();
    expect(code).toMatch(/^\d{6}$/);
  });

  it("hashes email OTPs case-insensitively on email and compares in constant time", () => {
    const h1 = hashEmailOtp("Borrower@Example.com", "123456", "signup");
    const h2 = hashEmailOtp("borrower@example.com", "123456", "signup");
    const h3 = hashEmailOtp("borrower@example.com", "654321", "signup");
    expect(timingSafeHashEquals(h1, h2)).toBe(true);
    expect(timingSafeHashEquals(h1, h3)).toBe(false);
  });
});
