
import os
import joblib
import pandas as pd

from flask import Blueprint, jsonify
from app import db
from app.models import Claim
from app.auth_utils import role_required

ml_bp = Blueprint("ml", __name__)

MODEL_PATH = os.path.join(
    os.path.dirname(os.path.dirname(__file__)),
    "ml",
    "models",
    "claim_risk_model.pkl"
)

FEATURES = [
    "claim_amount",
    "filing_delay_days",
    "incident_month",
    "incident_weekday"
]


@ml_bp.route("/predictions", methods=["GET"])
@role_required("Admin", "Manager")
def get_predictions():

    if not os.path.exists(MODEL_PATH):
        return jsonify({"error": "ML model not found"}), 500

    model = joblib.load(MODEL_PATH)

    claims = Claim.query.order_by(Claim.claim_id).all()

    records = []

    for claim in claims:

        filing_delay = None

        if claim.incident_date and claim.filed_date:
            filing_delay = (
                claim.filed_date - claim.incident_date
            ).days

        records.append({
            "claim_id": claim.claim_id,
            "claim_number": claim.claim_number,
            "claim_amount": float(claim.claim_amount),
            "filing_delay_days": filing_delay,
            "incident_month": (
                claim.incident_date.month
                if claim.incident_date else None
            ),
            "incident_weekday": (
                claim.incident_date.weekday()
                if claim.incident_date else None
            )
        })

    if not records:
        return jsonify([]), 200

    df = pd.DataFrame(records)

    for column in FEATURES:
        df[column] = pd.to_numeric(
            df[column], errors="coerce"
        )
        median_value = df[column].median()

        if pd.isna(median_value):
            median_value = 0

        df[column] = df[column].fillna(median_value)

    predictions = model.predict(df[FEATURES])
    scores = model.decision_function(df[FEATURES])

    results = []

    for index, record in enumerate(records):
        results.append({
            "claim_id": record["claim_id"],
            "claim_number": record["claim_number"],
            "claim_amount": record["claim_amount"],
            "anomaly_score": round(float(scores[index]), 6),
            "risk_level": (
                "Review" if predictions[index] == -1 else "Normal"
            )
        })

    return jsonify({
        "total_claims": len(results),
        "normal_claims": sum(
            item["risk_level"] == "Normal" for item in results
        ),
        "review_claims": sum(
            item["risk_level"] == "Review" for item in results
        ),
        "predictions": results
    }), 200
