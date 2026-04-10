from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from preprocess import FEATURE_COLS, SEASON_MAP, ZONES, compute_district_target_encoding, load_and_clean_fertilizer_csv

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "models" / "xgb_best_model.pkl"
SCALER_PATH = BASE_DIR / "models" / "scaler.pkl"
DISTRICT_JSON_PATH = BASE_DIR / "data" / "district_map.json"
DISTRICT_PKL_PATH = BASE_DIR / "data" / "district_map.pkl"
CSV_FALLBACK_PATH = BASE_DIR / "data" / "Fertilizer_Dataset.csv"


def _load_district_map() -> dict[str, float]:
    if DISTRICT_PKL_PATH.exists():
        obj = joblib.load(DISTRICT_PKL_PATH)
        if isinstance(obj, pd.Series):
            return obj.to_dict()
        if isinstance(obj, dict):
            return {str(k): float(v) for k, v in obj.items()}
        raise ValueError("district_map.pkl must be a pickle of dict or pandas Series")

    if DISTRICT_JSON_PATH.exists():
        with open(DISTRICT_JSON_PATH, encoding="utf-8") as f:
            raw = json.load(f)
        return {str(k): float(v) for k, v in raw.items()}

    if CSV_FALLBACK_PATH.exists():
        df = load_and_clean_fertilizer_csv(str(CSV_FALLBACK_PATH))
        return compute_district_target_encoding(df)

    raise FileNotFoundError(
        "Missing district encoding. Add one of:"
        f" {DISTRICT_JSON_PATH}, {DISTRICT_PKL_PATH}, or {CSV_FALLBACK_PATH}"
        " (or run: python build_district_map.py path/to/Fertilizer_Dataset.csv)"
    )


def load_artifacts():
    if not MODEL_PATH.exists():
        raise FileNotFoundError(
            f"Missing model at {MODEL_PATH}. Copy xgb_best_model.pkl from your notebook."
        )
    if not SCALER_PATH.exists():
        raise FileNotFoundError(
            f"Missing scaler at {SCALER_PATH}. Copy scaler.pkl from your notebook."
        )
    model = joblib.load(MODEL_PATH)
    scaler = joblib.load(SCALER_PATH)
    district_map = _load_district_map()
    return model, scaler, district_map


def encode_zone(zone: str) -> tuple[int, int, int]:
    z = zone.strip().lower()
    if z == "wet":
        return 1, 0, 0
    if z == "dry":
        return 0, 1, 0
    if z == "intermediate":
        return 0, 0, 1
    raise ValueError("agroZone must be Wet, Dry, or Intermediate")


def encode_season(season: str) -> int:
    s = season.strip().lower()
    if s == "maha":
        return SEASON_MAP["Maha"]
    if s == "yala":
        return SEASON_MAP["Yala"]
    raise ValueError("season must be Maha or Yala")


def build_feature_row(
    district_map: dict[str, float],
    body: dict,
) -> np.ndarray:
    district_raw = str(body.get("district", "")).strip()
    # Try exact match first, then title case (e.g. nuwara eliya -> Nuwara Eliya)
    district_key = district_raw
    if district_key not in district_map:
        titled = district_raw.title()
        if titled in district_map:
            district_key = titled
    if district_key not in district_map:
        raise ValueError(
            f"Unknown district: {district_raw!r}. "
            f"Use one of: {', '.join(sorted(district_map.keys()))}"
        )

    enc_d = float(district_map[district_key])
    zone_wet, zone_dry, zone_int = encode_zone(str(body.get("agroZone", "")))
    season_enc = encode_season(str(body.get("season", "")))

    row = {
        "District": enc_d,
        "Soil_pH": float(body["soilPh"]),
        "Total_N_percent": float(body["totalNPercent"]),
        "Available_P_mgkg": float(body["availablePMgkg"]),
        "Available_K_mgkg": float(body["availableKMgkg"]),
        "Organic_Carbon_percent": float(body["organicCarbonPercent"]),
        "Rainfall_30d_mm": float(body["rainfall30dMm"]),
        "Temperature_mean_C": float(body["temperatureMeanC"]),
        "Season_Encode": season_enc,
        "Zone_Wet": zone_wet,
        "Zone_Dry": zone_dry,
        "Zone_Intermediate": zone_int,
    }
    X = pd.DataFrame([row], columns=FEATURE_COLS)
    return X.values.astype(np.float64)


def predict_fertilizer(model, scaler, district_map: dict[str, float], body: dict) -> list[float]:
    X = build_feature_row(district_map, body)
    X_scaled = scaler.transform(X)
    pred = model.predict(X_scaled)
    out = np.asarray(pred).reshape(-1)
    return [float(x) for x in out]
