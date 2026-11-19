
import os
import pandas as pd

from app import create_app, db
from app.models import Claim


def prepare_claim_dataset():
    app = create_app()

    with app.app_context():
        claims = Claim.query.order_by(Claim.claim_id).all()

        records = []

        for claim in claims:
            filing_delay = None

            if claim.incident_date and claim.filed_date:
                filing_delay = (
                    claim.filed_date - claim.incident_date
                ).days

            if claim.incident_date:
                incident_month = claim.incident_date.month
                incident_weekday = claim.incident_date.weekday()
            else:
                incident_month = None
                incident_weekday = None

            records.append({
                "claim_id": claim.claim_id,
                "claim_amount": float(claim.claim_amount),
                "filing_delay_days": filing_delay,
                "incident_month": incident_month,
                "incident_weekday": incident_weekday
            })

        if not records:
            print("No claims found in the database.")
            return

        df = pd.DataFrame(records)

        # Replace missing numeric values with column medians.
        feature_columns = [
            "claim_amount",
            "filing_delay_days",
            "incident_month",
            "incident_weekday"
        ]

        for column in feature_columns:
            df[column] = pd.to_numeric(
                df[column], errors="coerce"
            )

            median_value = df[column].median()

            if pd.isna(median_value):
                median_value = 0

            df[column] = df[column].fillna(median_value)

        os.makedirs("ml_data", exist_ok=True)

        output_path = os.path.join(
            "ml_data",
            "claims_features.csv"
        )

        df.to_csv(output_path, index=False)

        print("\nML DATASET PREPARED SUCCESSFULLY")
        print("--------------------------------")
        print("Total claims:", len(df))
        print("Features:", feature_columns)
        print("Missing values:", df[feature_columns].isna().sum().sum())
        print("Dataset saved:", output_path)

        print("\nFirst 5 records:")
        print(df.head().to_string(index=False))


if __name__ == "__main__":
    prepare_claim_dataset()
