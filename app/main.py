# app/main.py
import os
import traceback
import numbers
import json
from pathlib import Path
from typing import List, Optional, Dict, Any
import time
from datetime import datetime
import sys

import pandas as pd
import numpy as np
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, FileResponse, Response
from fastapi.staticfiles import StaticFiles

from .schemas import PredictRequest, PredictBatchRequest, PredictResponse, ModelInfoResponse
from .model_loader import (
    load_model,
    get_input_columns_used_by_preprocessor,
    get_feature_names_after_preprocessing,
    get_onehot_mapping,
)
from .fe_utils import apply_fe

# Fix for pandas FutureWarning
pd.set_option('future.no_silent_downcasting', True)

# ------------------------------
# ASCII Art for Terminal
# ------------------------------
BANNER = """
╔═══════════════════════════════════════════════════════════════════════════╗
║                                                                           ║
║   ███████╗██╗   ██╗██████╗ ███████╗██████╗  ██████╗ █████╗ ██████╗       ║
║   ██╔════╝██║   ██║██╔══██╗██╔════╝██╔══██╗██╔════╝██╔══██╗██╔══██╗      ║
║   ███████╗██║   ██║██████╔╝█████╗  ██████╔╝██║     ███████║██████╔╝      ║
║   ╚════██║██║   ██║██╔═══╝ ██╔══╝  ██╔══██╗██║     ██╔══██║██╔══██╗      ║
║   ███████║╚██████╔╝██║     ███████╗██║  ██║╚██████╗██║  ██║██║  ██║      ║
║   ╚══════╝ ╚═════╝ ╚═╝     ╚══════╝╚═╝  ╚═╝ ╚═════╝╚═╝  ╚═╝╚═╝  ╚═╝      ║
║                                                                           ║
║   ██████╗ ██████╗ ██╗ ██████╗███████╗    █████╗ ██████╗ ██╗              ║
║   ██╔══██╗██╔══██╗██║██╔════╝██╔════╝   ██╔══██╗██╔══██╗██║              ║
║   ██████╔╝██████╔╝██║██║     █████╗     ███████║██████╔╝██║              ║
║   ██╔═══╝ ██╔══██╗██║██║     ██╔══╝     ██╔══██║██╔═══╝ ██║              ║
║   ██║     ██║  ██║██║╚██████╗███████╗   ██║  ██║██║     ██║              ║
║   ╚═╝     ╚═╝  ╚═╝╚═╝ ╚═════╝╚══════╝   ╚═╝  ╚═╝╚═╝     ╚═╝              ║
║                                                                           ║
╚═══════════════════════════════════════════════════════════════════════════╝
"""

MODEL_LOADED_BANNER = """
╔═══════════════════════════════════════════════════════════════════════════╗
║                                                                           ║
║    ███╗   ███╗ ██████╗ ██████╗ ███████╗██╗         ██╗      ██████╗      ║
║    ████╗ ████║██╔═══██╗██╔══██╗██╔════╝██║         ██║     ██╔═══██╗     ║
║    ██╔████╔██║██║   ██║██║  ██║█████╗  ██║         ██║     ██║   ██║     ║
║    ██║╚██╔╝██║██║   ██║██║  ██║██╔══╝  ██║         ██║     ██║   ██║     ║
║    ██║ ╚═╝ ██║╚██████╔╝██████╔╝███████╗███████╗    ███████╗╚██████╔╝     ║
║    ╚═╝     ╚═╝ ╚═════╝ ╚═════╝ ╚══════╝╚══════╝    ╚══════╝ ╚═════╝      ║
║                                                                           ║
╚═══════════════════════════════════════════════════════════════════════════╝
"""

# ------------------------------
# Paths & config
# ------------------------------
BASE_DIR = Path(__file__).resolve().parent.parent  # project root
STATIC_DIR = BASE_DIR / "static"

load_dotenv()
# Use absolute path so running from anywhere works
MODEL_PATH = os.getenv("MODEL_PATH", str(BASE_DIR / "models" / "rf_supercar_model.pkl"))
# Path to your supercar data CSV with actual prices
DATA_CSV_PATH = os.getenv("DATA_CSV_PATH", str(BASE_DIR / "data" / "supercars_train.csv"))

APP_TITLE = "Supercar Price Prediction API"
APP_DESC = "FastAPI service for a trained RandomForest pipeline with robust preprocessing."

app = FastAPI(title=APP_TITLE, description=APP_DESC, version="1.0.0")

# CORS (relaxed for dev—tighten in prod)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve static files
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Lazy model cache (load on first request)
pipeline = None
# DataFrame to store actual prices from CSV
actual_prices_df = None
# Cache for brands and models
brands_models_cache = None


# ------------------------------
# Helpers
# ------------------------------
def print_colorful(message: str, color: str = "yellow") -> None:
    """Print colorful terminal messages."""
    colors = {
        "red": "\033[91m",
        "green": "\033[92m",
        "yellow": "\033[93m",
        "blue": "\033[94m",
        "purple": "\033[95m",
        "cyan": "\033[96m",
        "white": "\033[97m",
        "end": "\033[0m",
    }
    
    print(f"{colors.get(color, colors['white'])}{message}{colors['end']}")


def ensure_pipeline():
    """Load the trained pipeline if not already loaded."""
    global pipeline
    if pipeline is None:
        try:
            start_time = time.time()
            pipeline = load_model(MODEL_PATH)
            load_time = time.time() - start_time
            
            # Print the model loaded banner
            print(MODEL_LOADED_BANNER)
            print_colorful(f"✅ MODEL LOADED SUCCESSFULLY in {load_time:.2f} seconds ✅", "green")
            print_colorful(f"📂 Model file: {os.path.basename(MODEL_PATH)}", "green")
            print_colorful(f"📊 Model type: {type(pipeline).__name__}", "green")
            print_colorful(f"⏱️ Load time: {load_time:.2f} seconds", "green")
            print_colorful(f"🔍 Model path: {MODEL_PATH}", "green")
            
            # Print a divider
            print_colorful("=" * 80, "green")
        except Exception as e:
            print_colorful(f"❌ MODEL LOADING ERROR: {str(e)} ❌", "red")
            print_colorful(f"📂 Failed to load model from: {MODEL_PATH}", "red")
            print_colorful(f"❓ Error details: {str(e)}", "red")
            print_colorful("=" * 80, "red")
            raise HTTPException(status_code=500, detail=f"Failed to load model: {e}")
    return pipeline


def ensure_actual_prices():
    """Load the CSV with actual prices if not already loaded."""
    global actual_prices_df, brands_models_cache
    if actual_prices_df is None:
        try:
            if os.path.exists(DATA_CSV_PATH):
                actual_prices_df = pd.read_csv(DATA_CSV_PATH)
                print_colorful(f"✅ ACTUAL PRICES DATA LOADED ✅", "green")
                print_colorful(f"📊 Loaded {len(actual_prices_df)} records from CSV", "green")
                print_colorful(f"📂 Source: {DATA_CSV_PATH}", "green")
                
                # Also build brands and models cache
                if brands_models_cache is None:
                    build_brands_models_cache()
            else:
                print_colorful(f"⚠️ WARNING: Actual prices CSV not found at {DATA_CSV_PATH} ⚠️", "yellow")
                actual_prices_df = pd.DataFrame()  # Empty DataFrame
        except Exception as e:
            print_colorful(f"❌ ERROR LOADING ACTUAL PRICES: {str(e)} ❌", "red")
            actual_prices_df = pd.DataFrame()  # Empty DataFrame
    return actual_prices_df


def build_brands_models_cache():
    """Build a cache of brands and their models from the CSV data."""
    global brands_models_cache, actual_prices_df
    
    if actual_prices_df is None or actual_prices_df.empty:
        return
    
    try:
        # Ensure we have the required columns
        if 'brand' in actual_prices_df.columns and 'model' in actual_prices_df.columns:
            # Group models by brand
            brands_models = {}
            for brand, group in actual_prices_df.groupby('brand'):
                if isinstance(brand, str) and brand.strip():  # Ensure valid brand name
                    models = group['model'].unique().tolist()
                    # Filter out any non-string or empty models
                    models = [m for m in models if isinstance(m, str) and m.strip()]
                    if models:
                        brands_models[brand] = models
            
            brands_models_cache = brands_models
            print_colorful(f"✅ BRANDS AND MODELS CACHE BUILT ✅", "green")
            print_colorful(f"📊 Cached {len(brands_models_cache)} brands with their models", "green")
        else:
            print_colorful("⚠️ WARNING: CSV missing brand or model columns for cache ⚠️", "yellow")
    except Exception as e:
        print_colorful(f"❌ ERROR BUILDING BRANDS/MODELS CACHE: {str(e)} ❌", "red")


def get_model_average_price(model_name: str, brand_name: str, filter_limited: Optional[bool] = None) -> Optional[float]:
    """
    Get the average price for a specific model with optional filtering by limited edition status.
    
    Args:
        model_name: The name of the model to get the average price for
        brand_name: The brand name for the model
        filter_limited: If True, filter for limited edition only. If False, filter for non-limited. 
                       If None, include all.
    
    Returns:
        The average price or None if no matching records found
    """
    df = ensure_actual_prices()
    
    if df.empty:
        return None
    
    # Ensure column names match your CSV
    brand_col = 'brand' if 'brand' in df.columns else None
    model_col = 'model' if 'model' in df.columns else None
    price_col = 'price' if 'price' in df.columns else None
    limited_col = 'limited_edition' if 'limited_edition' in df.columns else None
    
    if not all([brand_col, model_col, price_col, limited_col]):
        print_colorful(f"⚠️ WARNING: Missing required columns in CSV. Available columns: {df.columns.tolist()} ⚠️", "yellow")
        return None
    
    # Base filter for brand and model
    query = (df[brand_col].str.lower() == brand_name.lower()) & (df[model_col].str.lower() == model_name.lower())
    
    # Add limited edition filter if specified
    if filter_limited is not None:
        limited_val = 1 if filter_limited else 0
        query = query & (df[limited_col] == limited_val)
    
    # Get matching records
    matching_records = df[query]
    
    if len(matching_records) > 0:
        avg_price = float(matching_records[price_col].mean())
        return avg_price
    
    return None


def get_model_count(model_name: str, brand_name: str, filter_limited: Optional[bool] = None) -> int:
    """
    Get the count of records for a specific model with optional filtering by limited edition status.
    
    Args:
        model_name: The name of the model to get the count for
        brand_name: The brand name for the model
        filter_limited: If True, filter for limited edition only. If False, filter for non-limited.
                       If None, include all.
    
    Returns:
        The count of matching records
    """
    df = ensure_actual_prices()
    
    if df.empty:
        return 0
    
    # Ensure column names match your CSV
    brand_col = 'brand' if 'brand' in df.columns else None
    model_col = 'model' if 'model' in df.columns else None
    limited_col = 'limited_edition' if 'limited_edition' in df.columns else None
    
    if not all([brand_col, model_col, limited_col]):
        print_colorful(f"⚠️ WARNING: Missing required columns in CSV. Available columns: {df.columns.tolist()} ⚠️", "yellow")
        return 0
    
    # Base filter for brand and model
    query = (df[brand_col].str.lower() == brand_name.lower()) & (df[model_col].str.lower() == model_name.lower())
    
    # Add limited edition filter if specified
    if filter_limited is not None:
        limited_val = 1 if filter_limited else 0
        query = query & (df[limited_col] == limited_val)
    
    # Get matching records count
    return len(df[query])


def find_actual_price(brand: Optional[str], model: Optional[str], year: Optional[int], 
                     get_full_average: bool = False, limited_edition: int = 0) -> Dict[str, Any]:
    """Find the actual price and average model price from the CSV based on brand, model and year."""
    df = ensure_actual_prices()
    result = {
        "exact_price": None,
        "model_avg_price": None,
        "model_count": 0,
        "full_avg_price": None,
        "full_count": 0
    }
    
    if df.empty or not brand or not model:
        return result
    
    # Ensure column names match your CSV
    brand_col = 'brand' if 'brand' in df.columns else None
    model_col = 'model' if 'model' in df.columns else None
    year_col = 'year' if 'year' in df.columns else None
    price_col = 'price' if 'price' in df.columns else None
    limited_col = 'limited_edition' if 'limited_edition' in df.columns else None
    
    if not all([brand_col, model_col, year_col, price_col, limited_col]):
        print_colorful(f"⚠️ WARNING: Missing required columns in CSV. Available columns: {df.columns.tolist()} ⚠️", "yellow")
        return result
    
    # Find exact match for this car
    if brand and model and year:
        try:
            exact_matches = df[(df[brand_col].str.lower() == brand.lower()) & 
                              (df[model_col].str.lower() == model.lower()) & 
                              (df[year_col] == year)]
            
            if len(exact_matches) > 0:
                result["exact_price"] = float(exact_matches[price_col].iloc[0])
        except Exception as e:
            print_colorful(f"❌ ERROR FINDING EXACT PRICE: {str(e)} ❌", "red")
    
    # Determine limited edition status (True for limited edition, False for standard models)
    is_limited = limited_edition == 1
    
    # Get filtered average (by limited edition status)
    try:
        filtered_avg = get_model_average_price(model, brand, filter_limited=is_limited)
        filtered_count = get_model_count(model, brand, filter_limited=is_limited)
        
        if filtered_avg is not None:
            result["model_avg_price"] = filtered_avg
            result["model_count"] = filtered_count
            
            model_type = "limited edition" if is_limited else "standard"
            print_colorful(f"✅ FOUND {filtered_count} {model_type} MATCHES FOR {brand} {model} ✅", "blue")
            print_colorful(f"💰 Average price: ${filtered_avg:,.2f}", "blue")
    except Exception as e:
        print_colorful(f"❌ ERROR FINDING FILTERED AVERAGE PRICE: {str(e)} ❌", "red")
    
    # Get full average (all models regardless of limited edition status)
    if get_full_average:
        try:
            # Fixed approach: Directly query all models without limited edition filter
            # This ensures we get ALL models regardless of limited edition status
            base_query = (df[brand_col].str.lower() == brand.lower()) & (df[model_col].str.lower() == model.lower())
            all_matches = df[base_query]
            
            if len(all_matches) > 0:
                full_avg = float(all_matches[price_col].mean())
                full_count = len(all_matches)
                
                result["full_avg_price"] = full_avg
                result["full_count"] = full_count
                
                print_colorful(f"✅ FOUND {full_count} TOTAL MATCHES FOR {brand} {model} ✅", "blue")
                print_colorful(f"💰 Full average price: ${full_avg:,.2f}", "blue")
            else:
                print_colorful(f"⚠️ NO MODELS FOUND FOR {brand} {model} ⚠️", "yellow")
        except Exception as e:
            print_colorful(f"❌ ERROR FINDING FULL AVERAGE PRICE: {str(e)} ❌", "red")
            # Log the exact error for debugging
            print(traceback.format_exc())
    
    return result


def _predict_internal(items: List[dict]) -> List[dict]:
    pl = ensure_pipeline()
    try:
        # 1) Normalize inputs (turn "710" -> 710, drop empties)
        def _normalize_record_types(rec: dict) -> dict:
            out = {}
            for k, v in rec.items():
                if v in ("", None):
                    continue
                if isinstance(v, str):
                    vs = v.strip()
                    if vs == "":
                        continue
                    if vs.isdigit() or (vs.startswith("-") and vs[1:].isdigit()):
                        try:
                            out[k] = int(vs); continue
                        except: pass
                    try:
                        out[k] = float(vs); continue
                    except:
                        out[k] = vs; continue
                if isinstance(v, bool):
                    out[k] = 1 if v else 0; continue
                if isinstance(v, numbers.Number):
                    out[k] = v; continue
                out[k] = v
            return out

        items = [_normalize_record_types(i) for i in items]

        # 2) To DataFrame
        df = pd.DataFrame(items)

        # Log the prediction request
        print_colorful(f"✅ PREDICTION REQUEST RECEIVED ✅", "blue")
        for item in items:
            print_colorful(f"🚗 Brand: {item.get('brand', 'N/A')}, Model: {item.get('model', 'N/A')}, Year: {item.get('year', 'N/A')}", "blue")

        # 3) Apply SAME feature engineering
        df_fe = apply_fe(df)

        # 4) Align columns expected by the preprocessor
        info = get_input_columns_used_by_preprocessor(pl)
        num_cols = info["numerical"]
        cat_cols = info["categorical"]
        expected_cols = num_cols + cat_cols

        # Ensure all expected columns exist
        for c in expected_cols:
            if c not in df_fe.columns:
                df_fe[c] = pd.NA

        # 🔧 IMPORTANT: convert pandas NA -> numpy nan for sklearn compatibility
        # Fixed line to address FutureWarning
        df_fe = df_fe.replace({pd.NA: np.nan})

        # 🔧 Coerce numeric columns to numeric (errors -> NaN)
        if num_cols:
            df_fe[num_cols] = df_fe[num_cols].apply(pd.to_numeric, errors="coerce")

        # Keep only expected columns (tidy)
        X = df_fe[expected_cols]

        # 5) Predict
        preds = pl.predict(X)
        
        # 6) Find actual prices for comparison
        results = []
        for i, (item, pred) in enumerate(zip(items, preds)):
            result = {"predicted_price": float(pred)}
            
            # Look up actual price if we have brand, model, year
            brand = item.get('brand')
            model = item.get('model')
            year = item.get('year')
            get_full_average = item.get('get_full_average', False)
            limited_edition = item.get('limited_edition', 0)
            
            # Enhanced call with full average support
            price_info = find_actual_price(
                brand, 
                model, 
                year, 
                get_full_average=get_full_average,
                limited_edition=limited_edition
            )
            
            # Add exact price match if available
            if price_info["exact_price"] is not None:
                result["actual_price"] = price_info["exact_price"]
                # Calculate percentage difference
                if price_info["exact_price"] > 0:
                    pct_diff = ((pred - price_info["exact_price"]) / price_info["exact_price"]) * 100
                    result["percentage_difference"] = round(pct_diff, 2)
            
            # Add model average price if available
            if price_info["model_avg_price"] is not None:
                result["model_avg_price"] = price_info["model_avg_price"]
                result["model_count"] = price_info["model_count"]
                # Calculate percentage difference from model average
                if price_info["model_avg_price"] > 0:
                    avg_pct_diff = ((pred - price_info["model_avg_price"]) / price_info["model_avg_price"]) * 100
                    result["model_avg_percentage_difference"] = round(avg_pct_diff, 2)
            
            # Add full average price if available
            if price_info["full_avg_price"] is not None:
                result["full_avg_price"] = price_info["full_avg_price"]
                result["full_count"] = price_info["full_count"]
            
            results.append(result)
            
        return results

    except Exception as e:
        print_colorful("❌ PREDICT ERROR ❌", "red")
        print(traceback.format_exc())
        from fastapi import HTTPException
        raise HTTPException(status_code=500, detail=f"Prediction failed: {type(e).__name__}: {str(e)}")


# ------------------------------
# Startup event
# ------------------------------
@app.on_event("startup")
async def startup_event():
    print(BANNER)
    print_colorful("=== STARTING SUPERCAR PRICE PREDICTOR API ===", "cyan")
    # Pre-load model and data
    try:
        # Load model
        model_start_time = time.time()
        model = ensure_pipeline()
        model_load_time = time.time() - model_start_time
        if model is not None:
            print_colorful(f"✅ MODEL STATUS: LOADED ✅", "green")
            print_colorful(f"📊 Model type: {type(model).__name__}", "green")
            print_colorful(f"📂 Model path: {MODEL_PATH}", "green")
            print_colorful(f"⏱️ Load time: {model_load_time:.2f} seconds", "green")
        else:
            print_colorful(f"❌ MODEL STATUS: NOT LOADED ❌", "red")
        
        # Load data
        data_start_time = time.time()
        df = ensure_actual_prices()
        data_load_time = time.time() - data_start_time
        
        if df is not None and not df.empty:
            print_colorful(f"✅ DATA STATUS: LOADED ✅", "green")
            print_colorful(f"📊 Records: {len(df)}", "green")
            print_colorful(f"📂 Source: {DATA_CSV_PATH}", "green")
            print_colorful(f"⏱️ Load time: {data_load_time:.2f} seconds", "green")
        else:
            print_colorful(f"⚠️ DATA STATUS: NOT LOADED OR EMPTY ⚠️", "yellow")
        
        print_colorful("=== STARTUP COMPLETE ===", "green")
        
        # Log current time and server info
        current_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        print_colorful(f"🕒 Server started at: {current_time}", "cyan")
        print_colorful(f"🌐 API available at: http://localhost:8000", "cyan")
        print_colorful(f"📚 API docs at: http://localhost:8000/docs", "cyan")
        
    except Exception as e:
        print_colorful(f"❌ STARTUP ERROR: {str(e)} ❌", "red")
        print(traceback.format_exc())


# ------------------------------
# Routes
# ------------------------------
@app.get("/health")
def health():
    ok = False
    try:
        ensure_pipeline()
        ok = True
    except Exception as e:
        return {"ok": False, "model_path": MODEL_PATH, "error": str(e)}
    return {"ok": ok, "model_path": MODEL_PATH}


@app.get("/")
def root():
    """
    Root endpoint that serves the index.html file.
    
    This implementation fixes the Content-Length issue by using a raw Response
    instead of HTMLResponse for dynamic content.
    """
    index_path = STATIC_DIR / "index.html"
    if index_path.exists():
        # Read the HTML file
        html_content = index_path.read_text(encoding="utf-8")
        
        # Get brands and models from the CSV
        global brands_models_cache
        if brands_models_cache is None:
            ensure_actual_prices()  # This will also build the cache if needed
        
        if brands_models_cache:
            # Create a JavaScript object with the brands and models data
            brands_models_js = json.dumps(brands_models_cache, indent=2)
            
            # Replace the placeholder in the HTML with the actual data
            html_content = html_content.replace(
                "// Brands and models data will be fetched from the server\n    let brandsAndModels = {};",
                f"// Brands and models data from CSV\n    let brandsAndModels = {brands_models_js};"
            )
            
            # Add dynamic current year
            current_year = datetime.now().year
            html_content = html_content.replace(
                "const CURRENT_YEAR = new Date().getFullYear();",
                f"const CURRENT_YEAR = {current_year};"
            )
            
            print_colorful(f"Injected {len(brands_models_cache)} brands with their models into HTML", "green")
        
        # Create a Response object with the modified HTML content
        # This approach fixes the Content-Length issue by not pre-calculating content length
        return Response(
            content=html_content,
            media_type="text/html"
        )
    
    return Response(
        content="<h1>Supercar API</h1><p>Place your UI at <code>static/index.html</code>.</p>",
        media_type="text/html"
    )


# Avoid favicon 404 spam; serve file if present, else 204
@app.get("/favicon.ico")
def favicon():
    ico_path = STATIC_DIR / "favicon.ico"
    if ico_path.exists():
        return FileResponse(str(ico_path))
    return Response(content=b"", media_type="image/x-icon")


@app.get("/model-info", response_model=ModelInfoResponse)
def model_info():
    pl = ensure_pipeline()
    cols = get_input_columns_used_by_preprocessor(pl)
    feats = get_feature_names_after_preprocessing(pl)
    return ModelInfoResponse(
        numerical_cols=cols["numerical"],
        categorical_cols=cols["categorical"],
        feature_names_after_preprocessing=feats,
    )


@app.get("/api/brands-models")
def get_brands_and_models():
    """API endpoint to get all brands and their models from the dataset."""
    global brands_models_cache
    
    if brands_models_cache is None:
        ensure_actual_prices()  # This will also build the cache if needed
    
    if brands_models_cache:
        return brands_models_cache
    else:
        # Fallback if cache still doesn't exist
        return {
            "Ferrari": ["488 Pista", "SF90 Stradale", "F8 Tributo", "Roma", "812 Superfast"],
            "Lamborghini": ["Aventador", "Huracan", "Urus", "Sian"],
            "McLaren": ["720S", "Artura", "765LT", "GT"],
            "Porsche": ["911 Turbo S", "Taycan", "718 Cayman GT4"],
            "Bugatti": ["Chiron", "Veyron", "Divo"],
            "Aston Martin": ["DBS Superleggera", "Vantage", "DB11"]
        }


@app.get("/encoding-map")
def encoding_map():
    pl = ensure_pipeline()
    try:
        df = get_onehot_mapping(pl)
        return {
            "count": int(len(df)),
            "columns": list(df.columns),
            "rows": df.to_dict(orient="records"),
        }
    except Exception as e:
        print_colorful("❌ ENCODING MAP ERROR ❌", "red")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"Failed to build encoding map: {e}")


@app.post("/predict", response_model=None)  # Remove response model to allow flexible response
def predict(payload: PredictRequest, request: Request):
    start_time = time.time()
    client_ip = request.client.host if request.client else "unknown"
    
    try:
        # Get ID from request
        request_id = payload.id
        
        # Log request
        print_colorful(f"✅ PREDICTION REQUEST FROM {client_ip} ✅", "blue")
        print_colorful(f"🚗 Brand: {payload.brand}, Model: {payload.model}, Year: {payload.year}", "blue")
        
        # Make prediction with actual price comparison if available
        result = _predict_internal([payload.model_dump(exclude_unset=True)])[0]
        
        # Add ID to response
        result["id"] = request_id
        
        # Log prediction result
        pred_price = result.get("predicted_price", "unknown")
        model_avg_price = result.get("model_avg_price", "not available")
        model_count = result.get("model_count", 0)
        
        print_colorful(f"💰 Prediction: ${pred_price:,.2f}", "green")
        
        if isinstance(model_avg_price, (int, float)):
            print_colorful(f"📊 Model Average (from {model_count} cars): ${model_avg_price:,.2f}", "green")
        
        # Log response time
        response_time = time.time() - start_time
        print_colorful(f"⏱️ Response time: {response_time:.4f} seconds", "blue")
        
        return result
    except HTTPException:
        raise
    except Exception as e:
        print_colorful("❌ PREDICT WRAPPER ERROR ❌", "red")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(e)}")


@app.post("/predict-batch")
def predict_batch(payload: PredictBatchRequest):
    try:
        rows = [p.model_dump(exclude_unset=True) for p in payload.items]
        results = _predict_internal(rows)
        
        # Add IDs to results
        for req, res in zip(payload.items, results):
            res["id"] = req.id
            
        return {"items": results, "count": len(results)}
    except HTTPException:
        raise
    except Exception as e:
        print_colorful("❌ BATCH PREDICT ERROR ❌", "red")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"Batch prediction failed: {str(e)}")


# ------------------------------
# Utility Endpoints
# ------------------------------
@app.get("/stats")
def get_stats():
    """Get server statistics and model information."""
    stats = {
        "server": {
            "startup_time": startup_time,
            "uptime_seconds": time.time() - startup_time,
            "version": "1.0.0",
        },
        "model": {
            "path": MODEL_PATH,
            "loaded": pipeline is not None,
            "type": type(pipeline).__name__ if pipeline is not None else None,
            "filename": os.path.basename(MODEL_PATH),
        },
        "data": {
            "path": DATA_CSV_PATH,
            "loaded": actual_prices_df is not None,
            "record_count": len(actual_prices_df) if actual_prices_df is not None else 0,
        },
        "cache": {
            "brands_count": len(brands_models_cache) if brands_models_cache else 0,
        }
    }
    return stats


# Store startup time
startup_time = time.time()

# If this module is run directly, start the server
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)