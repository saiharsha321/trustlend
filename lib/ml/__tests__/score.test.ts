import { describe, expect, it } from "vitest";
import modelData from "@/lib/ml/model.json";
import { getModelMetadata, scoreLoan } from "@/lib/ml/score";

describe("ML credit-risk scoring", () => {
  it("scores a known-good applicant as Low risk", () => {
    const result = scoreLoan({
      monthlyIncome: 75000,
      requestedAmount: 50000,
      tenureMonths: 12,
      existingEmiDebt: 3000,
      onTimeRepaymentRatio: 0.99,
      employmentYears: 6,
      priorDefaults: 0,
    });
    expect(result.riskBand).toBe("Low");
    expect(result.trustScore).toBeGreaterThanOrEqual(720);
    expect(result.explanation.topFactors).toHaveLength(3);
  });

  it("scores a risky applicant as High risk and emits anomaly flags", () => {
    const result = scoreLoan({
      monthlyIncome: 18000,
      requestedAmount: 300000,
      tenureMonths: 36,
      existingEmiDebt: 13000,
      onTimeRepaymentRatio: 0.45,
      employmentYears: 0.5,
      priorDefaults: 2,
    });
    expect(result.riskBand).toBe("High");
    expect(result.trustScore).toBeLessThan(560);
    expect(result.explanation.flags.length).toBeGreaterThan(0);
  });

  it("has consistent logit and probability math across feature contributions", () => {
    const result = scoreLoan({
      monthlyIncome: 45000,
      requestedAmount: 80000,
      tenureMonths: 18,
      existingEmiDebt: 9000,
      onTimeRepaymentRatio: 0.88,
      employmentYears: 2.5,
      priorDefaults: 0,
    });
    const sumContributions = Object.values(result.contributions).reduce((a, b) => a + b, 0);
    const recomputedLogit = modelData.intercept + sumContributions;
    expect(recomputedLogit).toBeCloseTo(result.logit, 4);
    const recomputedProb = 1 / (1 + Math.exp(-recomputedLogit));
    expect(recomputedProb).toBeCloseTo(result.probabilityOfDefault, 3);
  });

  it("excludes all protected attributes from the model feature list", () => {
    const meta = getModelMetadata();
    const forbidden = ["gender", "caste", "religion", "ethnicity", "pin", "pincode", "location", "race", "age"];
    for (const feature of meta.featureOrder) {
      for (const word of forbidden) {
        expect(feature.toLowerCase()).not.toContain(word);
      }
    }
  });
});
