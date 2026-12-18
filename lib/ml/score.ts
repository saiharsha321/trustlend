import type { RiskExplanation, RiskFactor } from "@/db/schema";
import modelData from "@/lib/ml/model.json";

export type LoanScoreInput = {
  monthlyIncome: number;
  requestedAmount: number;
  tenureMonths: number;
  existingEmiDebt: number;
  onTimeRepaymentRatio: number;
  employmentYears: number;
  priorDefaults: number;
};

export type LoanScoreResult = {
  trustScore: number;
  riskBand: "Low" | "Medium" | "High";
  probabilityOfDefault: number;
  logit: number;
  contributions: Record<string, number>;
  explanation: RiskExplanation;
};

const FEATURE_LABELS: Record<string, { label: string; highRisk: string; lowRisk: string }> = {
  monthly_income: {
    label: "Monthly income",
    highRisk: "Lower monthly income raised risk",
    lowRisk: "Strong monthly income lowered risk",
  },
  requested_amount: {
    label: "Requested amount",
    highRisk: "Higher requested loan amount raised risk",
    lowRisk: "Moderate requested loan amount lowered risk",
  },
  tenure_months: {
    label: "Loan tenure",
    highRisk: "Longer repayment tenure raised risk",
    lowRisk: "Shorter repayment tenure lowered risk",
  },
  existing_emi_ratio: {
    label: "Debt-to-income ratio",
    highRisk: "High debt-to-income ratio raised risk",
    lowRisk: "Low debt-to-income ratio lowered risk",
  },
  on_time_repayment_ratio: {
    label: "On-time repayment history",
    highRisk: "Lower on-time repayment ratio raised risk",
    lowRisk: "Strong on-time repayment history lowered risk",
  },
  employment_years: {
    label: "Employment / business tenure",
    highRisk: "Shorter employment tenure raised risk",
    lowRisk: "Established employment tenure lowered risk",
  },
  prior_defaults: {
    label: "Prior defaults",
    highRisk: "Prior default history raised risk",
    lowRisk: "Zero prior defaults lowered risk",
  },
};

export function getModelMetadata() {
  return {
    version: modelData.version,
    trainedAt: modelData.trained_at,
    featureOrder: modelData.feature_order,
    metrics: modelData.metrics,
    thresholds: modelData.thresholds,
  };
}

export function scoreLoan(input: LoanScoreInput): LoanScoreResult {
  const safeIncome = Math.max(1, input.monthlyIncome);
  const existingEmiRatio = Math.min(2, Math.max(0, input.existingEmiDebt / safeIncome));

  const featureValues: Record<string, number> = {
    monthly_income: input.monthlyIncome,
    requested_amount: input.requestedAmount,
    tenure_months: input.tenureMonths,
    existing_emi_ratio: existingEmiRatio,
    on_time_repayment_ratio: input.onTimeRepaymentRatio,
    employment_years: input.employmentYears,
    prior_defaults: input.priorDefaults,
  };

  let logit = modelData.intercept;
  const contributions: Record<string, number> = {};
  const allFactors: RiskFactor[] = [];

  for (let i = 0; i < modelData.feature_order.length; i += 1) {
    const feature = modelData.feature_order[i];
    const value = featureValues[feature];
    const mean = modelData.means[i];
    const std = modelData.stds[i] || 1;
    const coef = modelData.coefficients[i];
    const z = (value - mean) / std;
    const contribution = coef * z;

    contributions[feature] = contribution;
    logit += contribution;

    const direction = contribution >= 0 ? "increases_risk" : "reduces_risk";
    const copy = FEATURE_LABELS[feature] ?? {
      label: feature,
      highRisk: `${feature} raised risk`,
      lowRisk: `${feature} lowered risk`,
    };

    allFactors.push({
      feature,
      label: copy.label,
      contribution: Number(contribution.toFixed(4)),
      direction,
      explanation: direction === "increases_risk" ? copy.highRisk : copy.lowRisk,
    });
  }

  const probabilityOfDefault = 1 / (1 + Math.exp(-logit));
  const rawScore = Math.round(900 - probabilityOfDefault * 600);
  const trustScore = Math.max(300, Math.min(900, rawScore));

  const riskBand: "Low" | "Medium" | "High" =
    trustScore >= modelData.thresholds.low_risk_min_score
      ? "Low"
      : trustScore >= modelData.thresholds.medium_risk_min_score
        ? "Medium"
        : "High";

  const topFactors = [...allFactors]
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .slice(0, 3);

  const flags: string[] = [];
  if (input.requestedAmount > safeIncome * 12) {
    flags.push("Requested amount exceeds 12x monthly income (anomaly flag).");
  }
  if (existingEmiRatio > 0.65) {
    flags.push("Existing monthly EMI exceeds 65% of monthly income.");
  }
  if (input.priorDefaults >= 2) {
    flags.push("Multiple prior defaults recorded in synthetic profile.");
  }

  return {
    trustScore,
    riskBand,
    probabilityOfDefault: Number(probabilityOfDefault.toFixed(4)),
    logit: Number(logit.toFixed(6)),
    contributions,
    explanation: {
      probabilityOfDefault: Number(probabilityOfDefault.toFixed(4)),
      modelVersion: modelData.version,
      topFactors,
      flags,
    },
  };
}
