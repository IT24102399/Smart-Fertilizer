"""
Build data/district_map.json from Fertilizer_Dataset.csv using the same logic as the notebook.

Usage:
  python build_district_map.py path/to/Fertilizer_Dataset.csv
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from preprocess import compute_district_target_encoding, load_and_clean_fertilizer_csv

BASE = Path(__file__).resolve().parent
OUT_PATH = BASE / "data" / "district_map.json"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("csv_path", help="Path to Fertilizer_Dataset.csv")
    args = ap.parse_args()
    df = load_and_clean_fertilizer_csv(args.csv_path)
    mapping = compute_district_target_encoding(df)
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(mapping, f, indent=2, sort_keys=True)
    print(f"Wrote {len(mapping)} districts to {OUT_PATH}")


if __name__ == "__main__":
    main()
