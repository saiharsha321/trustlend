# TrustLend Credit-Risk Model Card

> **Disclaimer:** This model is trained exclusively on synthetic data for the FinChain Forge 2K26 hackathon prototype. It is **not** a real credit decision engine, and fairness/disparate-impact across real populations has **not** been validated.

## Model Overview
- **Version:** `1.0.0`
- **Trained at:** `2026-12-18T12:50:57.865670+00:00`
- **Algorithm:** Standardized Logistic Regression (`StandardScaler` + `LogisticRegression` in scikit-learn)
- **Inference:** Pure TypeScript (`lib/ml/score.ts`) reading exported parameters from `lib/ml/model.json`

## Training Data & Features
- **Dataset:** 2,000 synthetic MSME borrower rows generated with fixed seed `42` (`scripts/ml/generate_data.py`).
- **Protected attributes:** **None.** Gender, caste, religion, ethnicity, and exact location/PIN are explicitly excluded.
- **Features (`feature_order`):**
  1. `monthly_income` (demo INR)
  2. `requested_amount` (demo INR)
  3. `tenure_months` (months)
  4. `existing_emi_ratio` (`existing_emi_debt / monthly_income`)
  5. `on_time_repayment_ratio` (0.0 to 1.0)
  6. `employment_years` (years)
  7. `prior_defaults` (integer count)

## Evaluation Metrics (80/20 Stratified Split)
- **Accuracy:** 0.8725
- **Precision:** 0.6471
- **Recall:** 0.3607
- **ROC-AUC:** 0.822
- **Confusion Matrix (`[[TN, FP], [FN, TP]]`):** `[[327, 12], [39, 22]]`

## Score & Band Mapping
- Probability of default $p \in (0, 1)$ is mapped linearly to TrustScore $\in [300, 900]$:
  - `TrustScore = clamp(round(900 - 600 * p), 300, 900)`
- **Bands:**
  - **Low Risk:** `TrustScore >= 720`
  - **Medium Risk:** `560 <= TrustScore < 720`
  - **High Risk:** `TrustScore < 560`

## Explainability
For each prediction, per-feature log-odds contributions are computed as `coef[i] * ((x[i] - mean[i]) / std[i])`. The top 3 factors by absolute contribution are surfaced with plain-language directionality.

## Sample Input / Output
**Input (low-risk synthetic applicant):**
```json
{
  "monthlyIncome": 65000,
  "requestedAmount": 50000,
  "tenureMonths": 12,
  "existingEmiDebt": 3000,
  "onTimeRepaymentRatio": 0.98,
  "employmentYears": 5.0,
  "priorDefaults": 0
}
```
**Output (illustrative structure from `scoreLoan`):**
```json
{
  "trustScore": 850,
  "riskBand": "Low",
  "probabilityOfDefault": 0.08,
  "topFactors": [
    { "feature": "on_time_repayment_ratio", "direction": "reduces_risk", "explanation": "Strong on-time repayment ratio lowered risk" },
    { "feature": "existing_emi_ratio", "direction": "reduces_risk", "explanation": "Low debt-to-income ratio lowered risk" },
    { "feature": "prior_defaults", "direction": "reduces_risk", "explanation": "Zero prior defaults lowered risk" }
  ]
}
```

## Limitations
- Synthetic label rule does not capture macroeconomic shocks, seasonality, or real-world bureau dynamics.
- Not calibrated for production underwriting or regulatory compliance.
- Fairness across protected groups is not validated because protected attributes are absent from synthetic generation.
