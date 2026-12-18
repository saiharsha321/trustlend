"""Train TrustLend's logistic regression credit-risk model and export model.json + MODEL_CARD.md."""

from __future__ import annotations

import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[2]
DATA_PATH = Path(__file__).resolve().parent / "synthetic_loans.csv"
MODEL_OUT = ROOT / "lib" / "ml" / "model.json"
CARD_OUT = ROOT / "docs" / "MODEL_CARD.md"

FEATURE_ORDER = [
    "monthly_income",
    "requested_amount",
    "tenure_months",
    "existing_emi_ratio",
    "on_time_repayment_ratio",
    "employment_years",
    "prior_defaults",
]

MODEL_VERSION = "1.0.0"


def load_dataset(path: Path) -> tuple[np.ndarray, np.ndarray]:
    rows: list[list[float]] = []
    labels: list[int] = []
    with path.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            rows.append([float(row[col]) for col in FEATURE_ORDER])
            labels.append(int(row["default"]))
    return np.array(rows, dtype=np.float64), np.array(labels, dtype=np.int64)


def main() -> None:
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Dataset not found at {DATA_PATH}. Run generate_data.py first.")

    X, y = load_dataset(DATA_PATH)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    clf = LogisticRegression(random_state=42, max_iter=1000)
    clf.fit(X_train_scaled, y_train)

    y_pred = clf.predict(X_test_scaled)
    y_prob = clf.predict_proba(X_test_scaled)[:, 1]

    accuracy = float(accuracy_score(y_test, y_pred))
    precision = float(precision_score(y_test, y_pred, zero_division=0))
    recall = float(recall_score(y_test, y_pred, zero_division=0))
    roc_auc = float(roc_auc_score(y_test, y_prob))
    cm = confusion_matrix(y_test, y_pred).tolist()

    trained_at = datetime.now(timezone.utc).isoformat()
    metrics = {
        "accuracy": round(accuracy, 4),
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "roc_auc": round(roc_auc, 4),
        "confusion_matrix": cm,
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "test_default_rate": round(float(y_test.mean()), 4),
    }

    print("Evaluation metrics (test split):")
    print(json.dumps(metrics, indent=2))

    model_payload = {
        "version": MODEL_VERSION,
        "trained_at": trained_at,
        "algorithm": "logistic_regression_with_standard_scaler",
        "feature_order": FEATURE_ORDER,
        "means": [round(float(v), 6) for v in scaler.mean_],
        "stds": [round(float(v), 6) for v in scaler.scale_],
        "coefficients": [round(float(v), 6) for v in clf.coef_[0]],
        "intercept": round(float(clf.intercept_[0]), 6),
        "thresholds": {
            "low_risk_min_score": 720,
            "medium_risk_min_score": 560,
        },
        "metrics": metrics,
    }

    MODEL_OUT.parent.mkdir(parents=True, exist_ok=True)
    MODEL_OUT.write_text(json.dumps(model_payload, indent=2) + "\n", encoding="utf-8")
    print(f"Exported model to {MODEL_OUT}")

    card = f"""# TrustLend Credit-Risk Model Card

> **Disclaimer:** This model is trained exclusively on synthetic data for the FinChain Forge 2K26 hackathon prototype. It is **not** a real credit decision engine, and fairness/disparate-impact across real populations has **not** been validated.

## Model Overview
- **Version:** `{MODEL_VERSION}`
- **Trained at:** `{trained_at}`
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
- **Accuracy:** {metrics["accuracy"]}
- **Precision:** {metrics["precision"]}
- **Recall:** {metrics["recall"]}
- **ROC-AUC:** {metrics["roc_auc"]}
- **Confusion Matrix (`[[TN, FP], [FN, TP]]`):** `{metrics["confusion_matrix"]}`

## Score & Band Mapping
- Probability of default $p \\in (0, 1)$ is mapped linearly to TrustScore $\\in [300, 900]$:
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
{{
  "monthlyIncome": 65000,
  "requestedAmount": 50000,
  "tenureMonths": 12,
  "existingEmiDebt": 3000,
  "onTimeRepaymentRatio": 0.98,
  "employmentYears": 5.0,
  "priorDefaults": 0
}}
```
**Output (illustrative structure from `scoreLoan`):**
```json
{{
  "trustScore": 850,
  "riskBand": "Low",
  "probabilityOfDefault": 0.08,
  "topFactors": [
    {{ "feature": "on_time_repayment_ratio", "direction": "reduces_risk", "explanation": "Strong on-time repayment ratio lowered risk" }},
    {{ "feature": "existing_emi_ratio", "direction": "reduces_risk", "explanation": "Low debt-to-income ratio lowered risk" }},
    {{ "feature": "prior_defaults", "direction": "reduces_risk", "explanation": "Zero prior defaults lowered risk" }}
  ]
}}
```

## Limitations
- Synthetic label rule does not capture macroeconomic shocks, seasonality, or real-world bureau dynamics.
- Not calibrated for production underwriting or regulatory compliance.
- Fairness across protected groups is not validated because protected attributes are absent from synthetic generation.
"""
    CARD_OUT.parent.mkdir(parents=True, exist_ok=True)
    CARD_OUT.write_text(card, encoding="utf-8")
    print(f"Exported model card to {CARD_OUT}")


if __name__ == "__main__":
    main()
