# Supercar Price Prediction API (FastAPI)

Serve your trained RandomForest pipeline to predict supercar prices.

## Features
- Loads a `.pkl` pipeline trained with `ColumnTransformer + OneHotEncoder + RandomForest`
- Re-creates **feature engineering** used in training (service date, performance/luxury metrics, etc.)
- Endpoints:
  - `GET /health` – model status
  - `GET /model-info` – expected raw columns and final feature names
  - `GET /encoding-map` – string → one-hot columns with indices
  - `POST /predict` – single item
  - `POST /predict-batch` – multiple items
  - `GET /` – tiny web UI

## Quickstart (local)
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # edit MODEL_PATH if needed
# Place your trained model at models/rf_supercar_model.pkl
bash run.sh
