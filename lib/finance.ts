/**
 * Financial math helpers for TrustLend simulated loans (demo INR).
 * Uses standard reducing-balance EMI calculation.
 */

export function calculateEmi(principal: number, annualRateBps: number, tenureMonths: number): number {
  if (principal <= 0 || tenureMonths <= 0) {
    throw new Error("Principal and tenure must be positive.");
  }
  const monthlyRate = annualRateBps / 10000 / 12;
  if (monthlyRate === 0) {
    return Math.round(principal / tenureMonths);
  }
  const factor = Math.pow(1 + monthlyRate, tenureMonths);
  const emi = (principal * monthlyRate * factor) / (factor - 1);
  return Math.round(emi);
}

export type ScheduledInstallment = {
  installmentNo: number;
  amount: number;
  principalPart: number;
  interestPart: number;
  remainingPrincipal: number;
};

/**
 * Generates a reducing-balance amortization schedule.
 * The final installment adjusts for rounding so total principal equals the loan amount.
 */
export function buildAmortizationSchedule(
  principal: number,
  annualRateBps: number,
  tenureMonths: number,
): ScheduledInstallment[] {
  const emi = calculateEmi(principal, annualRateBps, tenureMonths);
  const monthlyRate = annualRateBps / 10000 / 12;
  let remaining = principal;
  const schedule: ScheduledInstallment[] = [];

  for (let i = 1; i <= tenureMonths; i += 1) {
    const interestPart = Math.round(remaining * monthlyRate);
    let principalPart = i === tenureMonths ? remaining : Math.min(remaining, Math.max(0, emi - interestPart));
    if (i < tenureMonths && principalPart <= 0) {
      principalPart = Math.min(remaining, Math.round(principal / tenureMonths));
    }
    const amount = i === tenureMonths ? principalPart + interestPart : emi;
    remaining = Math.max(0, remaining - principalPart);
    schedule.push({
      installmentNo: i,
      amount,
      principalPart,
      interestPart,
      remainingPrincipal: remaining,
    });
  }

  return schedule;
}
