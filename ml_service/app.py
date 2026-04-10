"""
Fertilizer recommendation API (matches Fertilizer_Recommandation.ipynb).

POST /predict
  JSON body: district, agroZone, season, soilPh, totalNPercent, availablePMgkg,
             availableKMgkg, organicCarbonPercent, rainfall30dMm, temperatureMeanC

GET /health
GET /meta   — districts list + schema hints
"""

from __future__ import annotations

import os
import traceback

from flask import Flask, jsonify, request

from inference import load_artifacts, predict_fertilizer

app = Flask(__name__)

_model = None
_scaler = None
_district_map = None


def get_artifacts():
    global _model, _scaler, _district_map
    if _model is None:
        _model, _scaler, _district_map = load_artifacts()
    return _model, _scaler, _district_map


@app.get("/health")
def health():
    """Liveness: process is up (used by Node dev auto-start)."""
    return jsonify({"ok": True, "service": "fertilizer-ml"})


@app.get("/ready")
def ready():
    """Readiness: model + scaler + district map load successfully."""
    try:
        get_artifacts()
        return jsonify({"ok": True})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 503


@app.get("/meta")
def meta():
    try:
        _m, _s, dmap = get_artifacts()
    except Exception as e:
        return jsonify({"error": str(e)}), 503
    return jsonify(
        {
            "districts": sorted(dmap.keys()),
            "agroZones": ["Wet", "Dry", "Intermediate"],
            "seasons": ["Maha", "Yala"],
            "outputs": [
                {"key": "ureaKgHa", "label": "Urea", "unit": "kg/ha"},
                {"key": "tspKgHa", "label": "TSP", "unit": "kg/ha"},
                {"key": "mopKgHa", "label": "MOP", "unit": "kg/ha"},
            ],
        }
    )


@app.post("/predict")
def predict():
    try:
        model, scaler, dmap = get_artifacts()
    except Exception as e:
        return jsonify({"error": str(e)}), 503

    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({"error": "JSON body required"}), 400

    try:
        raw = predict_fertilizer(model, scaler, dmap, body)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception:
        traceback.print_exc()
        return jsonify({"error": "Prediction failed"}), 500

    if len(raw) != 3:
        return jsonify({"error": f"Expected 3 outputs, got {len(raw)}"}), 500

    return jsonify(
        {
            "ureaKgHa": raw[0],
            "tspKgHa": raw[1],
            "mopKgHa": raw[2],
            "prediction": raw,
        }
    )


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5050"))
    app.run(host="0.0.0.0", port=port, debug=os.environ.get("FLASK_DEBUG") == "1")
