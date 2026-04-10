"""
Mirrors Fertilizer_Recommandation.ipynb preprocessing for the fertilizer dataset.
"""

from __future__ import annotations

import pandas as pd
from sklearn.model_selection import train_test_split

SEASON_MAP = {"Yala": 0, "Maha": 1}
ZONES = ("Wet", "Dry", "Intermediate")

FEATURE_COLS = [
    "District",
    "Soil_pH",
    "Total_N_percent",
    "Available_P_mgkg",
    "Available_K_mgkg",
    "Organic_Carbon_percent",
    "Rainfall_30d_mm",
    "Temperature_mean_C",
    "Season_Encode",
    "Zone_Wet",
    "Zone_Dry",
    "Zone_Intermediate",
]

TARGET_COLS = ["Urea_kg_ha", "TSP_kg_ha", "MOP_kg_ha"]


def load_and_clean_fertilizer_csv(path: str) -> pd.DataFrame:
    df = pd.read_csv(path)
    if "Sample_ID" in df.columns:
        df.drop("Sample_ID", axis=1, inplace=True)
    drop_rec = [
        c
        for c in (
            "Recommended_N_kg_ha",
            "Recommended_P2O5_kg_ha",
            "Recommended_K2O_kg_ha",
        )
        if c in df.columns
    ]
    if drop_rec:
        df.drop(columns=drop_rec, inplace=True)

    for col in df.columns:
        if df[col].dtype != "object":
            med = df[col].median()
            df[col] = df[col].fillna(med)

    df["Season_Encode"] = df["Season"].map(SEASON_MAP)
    for zone in ZONES:
        df[f"Zone_{zone}"] = df["Agro_Zone"].apply(lambda x: 1 if x == zone else 0)

    return df


def compute_district_target_encoding(df: pd.DataFrame) -> dict[str, float]:
    """Same train split + map_dist as notebook (random_state=42)."""
    X = df[FEATURE_COLS].copy()
    y = df[TARGET_COLS].copy()
    X_train, _X_test, y_train, _y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )
    map_dist = (
        y_train["Urea_kg_ha"].groupby(X_train["District"]).mean()
        + y_train["TSP_kg_ha"].groupby(X_train["District"]).mean()
        + y_train["MOP_kg_ha"].groupby(X_train["District"]).mean()
    ) / 3.0
    return map_dist.to_dict()
