"""Generate a synthetic, privacy-safe lending dataset for TrustLend ML training.

No protected or sensitive attributes (gender, caste, religion, ethnicity, PIN/location)
are included. All values are synthetic and generated with a fixed seed for reproducibility.
"""

from __future__ import annotations

import csv
from pathlib import Path
import numpy as np

SEED = 42
N_ROWS = 2000
OUT_PATH = Path(__file__).resolve().parent / "synthetic_loans.csv"


def main() -> None:
    rng = np.random.default_rng(SEED)

    monthly_income = rng.lognormal(mean=10.55, sigma=0.45, size=N_ROWS).clip(8000, 300000).round().astype(int)
    requested_amount = (monthly_income * rng.uniform(0.8, 10.0, size=N_ROWS)).clip(5000, 1500000).round().astype(int)
    tenure_months = rng.choice([3, 6, 9, 12, 18, 24, 36], size=N_ROWS, p=[0.08, 0.16, 0.12, 0.28, 0.14, 0.14, 0.08])
    existing_emi_ratio = rng.beta(a=2.0, b=5.5, size=N_ROWS).clip(0.0, 0.90).round(4)
    on_time_repayment_ratio = rng.beta(a=6.5, b=1.4, size=N_ROWS).clip(0.35, 1.0).round(4)
    employment_years = rng.gamma(shape=2.2, scale=2.0, size=N_ROWS).clip(0.0, 30.0).round(1)
    prior_defaults = rng.choice([0, 1, 2, 3], size=N_ROWS, p=[0.78, 0.14, 0.06, 0.02])

    # Documented noisy ground-truth log-odds rule for synthetic default label
    loan_to_income = requested_amount / np.maximum(monthly_income, 1)
    logit = (
        -1.35
        - 0.22 * (monthly_income / 30000.0)
        + 0.24 * loan_to_income
        + 0.025 * tenure_months
        + 3.40 * existing_emi_ratio
        - 3.80 * on_time_repayment_ratio
        - 0.14 * employment_years
        + 1.35 * prior_defaults
        + rng.normal(0.0, 0.55, size=N_ROWS)
    )
    prob = 1.0 / (1.0 + np.exp(-logit))
    default = (rng.uniform(0.0, 1.0, size=N_ROWS) < prob).astype(int)

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = [
        "monthly_income",
        "requested_amount",
        "tenure_months",
        "existing_emi_ratio",
        "on_time_repayment_ratio",
        "employment_years",
        "prior_defaults",
        "default",
    ]
    with OUT_PATH.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for i in range(N_ROWS):
            writer.writerow(
                {
                    "monthly_income": int(monthly_income[i]),
                    "requested_amount": int(requested_amount[i]),
                    "tenure_months": int(tenure_months[i]),
                    "existing_emi_ratio": float(existing_emi_ratio[i]),
                    "on_time_repayment_ratio": float(on_time_repayment_ratio[i]),
                    "employment_years": float(employment_years[i]),
                    "prior_defaults": int(prior_defaults[i]),
                    "default": int(default[i]),
                }
            )

    default_rate = float(default.mean())
    print(f"Generated {N_ROWS} synthetic rows at {OUT_PATH} (default rate: {default_rate:.3f})")


if __name__ == "__main__":
    main()
