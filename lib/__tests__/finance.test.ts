import { describe, expect, it } from "vitest";
import { buildAmortizationSchedule, calculateEmi } from "@/lib/finance";

describe("finance helpers", () => {
  it("calculates reducing-balance EMI accurately", () => {
    // 100,000 at 12% APR (1200 bps) for 12 months => ~8,885
    const emi = calculateEmi(100000, 1200, 12);
    expect(emi).toBe(8885);
  });

  it("handles zero interest rate", () => {
    expect(calculateEmi(12000, 0, 12)).toBe(1000);
  });

  it("builds a complete amortization schedule whose principal sums to loan amount", () => {
    const schedule = buildAmortizationSchedule(50000, 1200, 6);
    expect(schedule).toHaveLength(6);
    const totalPrincipal = schedule.reduce((sum, item) => sum + item.principalPart, 0);
    expect(totalPrincipal).toBe(50000);
    expect(schedule[schedule.length - 1]?.remainingPrincipal).toBe(0);
  });
});
