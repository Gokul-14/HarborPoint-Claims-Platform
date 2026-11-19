
import os
import joblib
import pandas as pd

from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline


DATA_PATH = "ml_data/claims_features.csv"
MODEL_DIR = "app/ml/models"
MODEL_PATH = os.path.join(MODEL_DIR, "claim_risk_model.pkl")

FEATURES = [
    "claim_amount",
    "filing_delay_days",
    "incident_month",
    "incident_weekday"
]


def train_model():
    if not os.path.exists(DATA_PATH):
        raise FileNotFoundError(
            "Dataset not found. Run prepare_dataset.py first."
        )

    df = pd.read_csv(DATA_PATH)

    if len(df) < 20:
        raise ValueError(
            "At least 20 claims are required for this initial model."
        )

    X = df[FEATURES]

    model = Pipeline([
        ("scaler", StandardScaler()),
        ("isolation_forest", IsolationForest(
            n_estimators=200,
            contamination=0.05,
            random_state=42
        ))
    ])

    model.fit(X)

    predictions = model.predict(X)
    scores = model.decision_function(X)

    df["anomaly_prediction"] = predictions
    df["anomaly_score"] = scores
    df["risk_level"] = [
        "Review" if prediction == -1 else "Normal"
        for prediction in predictions
    ]

    os.makedirs(MODEL_DIR, exist_ok=True)
    joblib.dump(model, MODEL_PATH)

    print("\nMODEL TRAINING COMPLETED")
    print("------------------------")
    print("Total claims:", len(df))
    print("Normal claims:", int((predictions == 1).sum()))
    print("Unusual claims:", int((predictions == -1).sum()))
    print("Model saved:", MODEL_PATH)

    print("\nSample predictions:")
    print(
        df[
            [
                "claim_id",
                "claim_amount",
                "anomaly_score",
                "risk_level"
            ]
        ].head(10).to_string(index=False)
    )

    # Save predictions for inspection.
    df.to_csv(
        "ml_data/claim_predictions.csv",
        index=False
    )


if __name__ == "__main__":
    train_model()
