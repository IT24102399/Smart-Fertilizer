Place one of the following so the API can map district names to numbers (same as your notebook):

1) district_map.json — run from ml_service folder:
   python build_district_map.py "C:\path\to\Fertilizer_Dataset.csv"

2) district_map.pkl — optional: from notebook after computing map_dist:
   joblib.dump(map_dist, "district_map.pkl")

3) Fertilizer_Dataset.csv — copy here to auto-build district encoding on startup (same as option 1).
