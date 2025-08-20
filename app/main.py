# app/main.py
import os
import traceback
import numbers
import json
from pathlib import Path
from typing import List, Optional, Dict, Any, Union
import time
from datetime import datetime, timedelta
import sys

import pandas as pd
import numpy as np
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, Depends, Form, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, FileResponse, Response, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from pydantic import BaseModel
from .middleware import AuthMiddleware
# Import your existing modules
from .schemas import PredictRequest, PredictBatchRequest, PredictResponse, ModelInfoResponse
from .model_loader import (
    load_model,
    get_input_columns_used_by_preprocessor,
    get_feature_names_after_preprocessing,
    get_onehot_mapping,
)
from .fe_utils import apply_fe

# Import authentication and database modules
from .auth import (
    authenticate_user, 
    create_access_token, 
    get_current_user, 
    get_current_active_user,
    get_admin_user,
    get_password_hash,
    ACCESS_TOKEN_EXPIRE_MINUTES
)
from .database import get_db, IN_MEMORY_DATA, get_database_status
from .models import User, Contact, Prediction
from .user_schemas import (
    UserCreate, 
    UserResponse, 
    UserUpdate, 
    PasswordChange, 
    ContactCreate, 
    ContactResponse,
    PredictionCreate,
    PredictionResponse,
    Token
)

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

# ------------------------------
# Paths & config
# ------------------------------
BASE_DIR = Path(__file__).resolve().parent.parent  # project root
STATIC_DIR = BASE_DIR / "static"
TEMPLATES_DIR = BASE_DIR / "templates"

load_dotenv()
# Use absolute path so running from anywhere works
MODEL_PATH = os.getenv("MODEL_PATH", str(BASE_DIR / "models" / "rf_supercar_model.pkl"))
# Path to your supercar data CSV with actual prices
DATA_CSV_PATH = os.getenv("DATA_CSV_PATH", str(BASE_DIR / "data" / "supercars_train.csv"))

APP_TITLE = "Supercar Price Prediction API"
APP_DESC = "FastAPI service for a trained RandomForest pipeline with robust preprocessing and user management."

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

# Set up Jinja2 templates if templates directory exists
if TEMPLATES_DIR.exists():
    templates = Jinja2Templates(directory=str(TEMPLATES_DIR))
else:
    templates = None

# Lazy model cache (load on first request)
pipeline = None
# DataFrame to store actual prices from CSV
actual_prices_df = None
# Cache for brands and models
brands_models_cache = None

# Store startup time
startup_time = time.time()
app.add_middleware(AuthMiddleware)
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
            
            print_colorful(f"✅ MODEL LOADED SUCCESSFULLY in {load_time:.2f} seconds ✅", "green")
            print_colorful(f"📂 Model file: {os.path.basename(MODEL_PATH)}", "green")
            print_colorful(f"📊 Model type: {type(pipeline).__name__}", "green")
            
        except Exception as e:
            print_colorful(f"❌ MODEL LOADING ERROR: {str(e)} ❌", "red")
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
        else:
            print_colorful("⚠️ WARNING: CSV missing brand or model columns for cache ⚠️", "yellow")
    except Exception as e:
        print_colorful(f"❌ ERROR BUILDING BRANDS/MODELS CACHE: {str(e)} ❌", "red")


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
    
    if not all([brand_col, model_col, year_col, price_col]):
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
    
    # Get model average
    try:
        base_query = (df[brand_col].str.lower() == brand.lower()) & (df[model_col].str.lower() == model.lower())
        all_matches = df[base_query]
        
        if len(all_matches) > 0:
            avg_price = float(all_matches[price_col].mean())
            count = len(all_matches)
            
            result["model_avg_price"] = avg_price
            result["model_count"] = count
            
            if get_full_average:
                result["full_avg_price"] = avg_price
                result["full_count"] = count
                
    except Exception as e:
        print_colorful(f"❌ ERROR FINDING AVERAGE PRICE: {str(e)} ❌", "red")
    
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
        raise HTTPException(status_code=500, detail=f"Prediction failed: {type(e).__name__}: {str(e)}")


# ------------------------------
# Startup event
# ------------------------------
@app.on_event("startup")
async def startup_event():
    print(BANNER)
    print_colorful("=== STARTING SUPERCAR PRICE PREDICTOR API WITH USER MANAGEMENT ===", "cyan")
    
    # Check database status
    db_status = get_database_status()
    if db_status["connection"]:
        print_colorful("✅ DATABASE STATUS: CONNECTED ✅", "green")
    else:
        print_colorful("⚠️ DATABASE STATUS: USING IN-MEMORY FALLBACK ⚠️", "yellow")
        print_colorful(f"Reason: {db_status['message']}", "yellow")
    
    # Pre-load model and data
    try:
        # Load model
        model_start_time = time.time()
        model = ensure_pipeline()
        model_load_time = time.time() - model_start_time
        if model is not None:
            print_colorful(f"✅ MODEL STATUS: LOADED ✅", "green")
        
        # Load data
        data_start_time = time.time()
        df = ensure_actual_prices()
        data_load_time = time.time() - data_start_time
        
        if df is not None and not df.empty:
            print_colorful(f"✅ DATA STATUS: LOADED ({len(df)} records) ✅", "green")
        else:
            print_colorful(f"⚠️ DATA STATUS: NOT LOADED OR EMPTY ⚠️", "yellow")
        
        print_colorful("=== STARTUP COMPLETE ===", "green")
        
        # Log current time and server info
        current_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        print_colorful(f"🕐 Server started at: {current_time}", "cyan")
        print_colorful(f"🌐 API available at: http://localhost:8000", "cyan")
        print_colorful(f"🏠 Home page at: http://localhost:8000/home", "cyan")
        print_colorful(f"📚 API docs at: http://localhost:8000/docs", "cyan")
        
    except Exception as e:
        print_colorful(f"❌ STARTUP ERROR: {str(e)} ❌", "red")
        print(traceback.format_exc())


# ------------------------------
# Page Routes (HTML Templates)
# ------------------------------

@app.get("/", response_class=HTMLResponse)
async def root(request: Request, current_user = Depends(get_current_active_user)):
    """Root endpoint that serves the prediction page (index.html) for authenticated users."""
    try:
        # User is authenticated, serve the prediction page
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
                
                print_colorful(f"Served prediction page to authenticated user: {current_user.username}", "green")
            
            # Create a Response object with the modified HTML content
            return Response(
                content=html_content,
                media_type="text/html"
            )
        
        return Response(
            content="<h1>Prediction Page Not Found</h1><p>The prediction interface is not available.</p>",
            media_type="text/html"
        )
    except Exception as e:
        # Log the error
        print_colorful(f"Error serving index page: {str(e)}", "red")
        # Redirect to login
        return RedirectResponse(url="/login", status_code=302)


@app.get("/home", response_class=HTMLResponse)
async def home_page(request: Request):
    """Serve the home page (public access)"""
    if templates:
        return templates.TemplateResponse("home.html", {"request": request})
    else:
        # Fallback HTML if no templates
        return HTMLResponse(content="""
<!DOCTYPE html>
<html>
<head>
    <title>Supercar Price Predictor</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 40px; }
        .container { max-width: 800px; margin: 0 auto; }
        .btn { display: inline-block; padding: 10px 20px; background: #007bff; color: white; text-decoration: none; border-radius: 5px; margin: 5px; }
        .btn:hover { background: #0056b3; }
    </style>
</head>
<body>
    <div class="container">
        <h1>🏎️ Supercar Price Predictor</h1>
        <p>Welcome to the ultimate supercar valuation tool! Get accurate price predictions for luxury vehicles using advanced machine learning.</p>
        
        <h2>🚀 Get Started</h2>
        <p>To access the price prediction tool, please create an account or log in:</p>
        
        <a href="/login" class="btn">Login</a>
        <a href="/signup" class="btn">Sign Up</a>
        
        <h2>✨ Features</h2>
        <ul>
            <li>🎯 Accurate ML-powered price predictions</li>
            <li>📊 Compare with actual market data</li>
            <li>💾 Save and track your predictions</li>
            <li>🔒 Secure user accounts</li>
            <li>📱 Mobile-friendly interface</li>
        </ul>
        
        <h2>🔗 Quick Links</h2>
        <ul>
            <li><a href="/docs">API Documentation</a></li>
            <li><a href="/health">System Health</a></li>
        </ul>
    </div>
</body>
</html>
        """)


@app.get("/login", response_class=HTMLResponse)
async def login_page(request: Request):
    """Serve the login page"""
    if templates:
        return templates.TemplateResponse("login.html", {"request": request})
    else:
        # Fallback login form
        return HTMLResponse(content="""
<!DOCTYPE html>
<html>
<head>
    <title>Login - Supercar Price Predictor</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 40px; background: #f5f5f5; }
        .container { max-width: 400px; margin: 0 auto; background: white; padding: 40px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        .form-group { margin-bottom: 20px; }
        label { display: block; margin-bottom: 5px; font-weight: bold; }
        input[type="text"], input[type="password"] { width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px; box-sizing: border-box; }
        .btn { width: 100%; padding: 12px; background: #007bff; color: white; border: none; border-radius: 5px; cursor: pointer; }
        .btn:hover { background: #0056b3; }
        .error { color: red; margin-top: 10px; }
        .success { color: green; margin-top: 10px; }
        a { color: #007bff; }
    </style>
</head>
<body>
    <div class="container">
        <h1>🔐 Login</h1>
        <form id="loginForm" onsubmit="handleLogin(event)">
            <div class="form-group">
                <label for="username">Username</label>
                <input type="text" id="username" name="username" required>
            </div>
            <div class="form-group">
                <label for="password">Password</label>
                <input type="password" id="password" name="password" required>
            </div>
            <button type="submit" class="btn">Login</button>
        </form>
        <div id="message"></div>
        <p>Don't have an account? <a href="/signup">Sign up here</a></p>
        <p><a href="/home">← Back to Home</a></p>
    </div>

    <script>
        async function handleLogin(event) {
            event.preventDefault();
            
            const username = document.getElementById('username').value;
            const password = document.getElementById('password').value;
            const messageDiv = document.getElementById('message');
            
            try {
                const formData = new URLSearchParams();
                formData.append('username', username);
                formData.append('password', password);
                
                const response = await fetch('/users/token', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded'
                    },
                    body: formData
                });
                
                if (response.ok) {
                    const data = await response.json();
                    localStorage.setItem('access_token', data.access_token);
                    messageDiv.innerHTML = '<div class="success">Login successful! Redirecting...</div>';
                    setTimeout(() => {
                        window.location.href = '/';
                    }, 1000);
                } else {
                    messageDiv.innerHTML = '<div class="error">Invalid credentials. Try username: admin, password: admin123</div>';
                }
            } catch (error) {
                messageDiv.innerHTML = '<div class="error">Login error. Please try again.</div>';
            }
        }
    </script>
</body>
</html>
        """)


@app.get("/signup", response_class=HTMLResponse)
async def signup_page(request: Request):
    """Serve the signup page"""
    if templates:
        return templates.TemplateResponse("signup.html", {"request": request})
    else:
        # Fallback signup form
        return HTMLResponse(content="""
<!DOCTYPE html>
<html>
<head>
    <title>Sign Up - Supercar Price Predictor</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 40px; background: #f5f5f5; }
        .container { max-width: 400px; margin: 0 auto; background: white; padding: 40px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        .form-group { margin-bottom: 20px; }
        label { display: block; margin-bottom: 5px; font-weight: bold; }
        input[type="text"], input[type="email"], input[type="password"] { width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px; box-sizing: border-box; }
        .btn { width: 100%; padding: 12px; background: #28a745; color: white; border: none; border-radius: 5px; cursor: pointer; }
        .btn:hover { background: #218838; }
        .error { color: red; margin-top: 10px; }
        .success { color: green; margin-top: 10px; }
        a { color: #007bff; }
    </style>
</head>
<body>
    <div class="container">
        <h1>📝 Sign Up</h1>
        <form id="signupForm" onsubmit="handleSignup(event)">
            <div class="form-group">
                <label for="username">Username *</label>
                <input type="text" id="username" name="username" required>
            </div>
            <div class="form-group">
                <label for="email">Email *</label>
                <input type="email" id="email" name="email" required>
            </div>
            <div class="form-group">
                <label for="first_name">First Name</label>
                <input type="text" id="first_name" name="first_name">
            </div>
            <div class="form-group">
                <label for="last_name">Last Name</label>
                <input type="text" id="last_name" name="last_name">
            </div>
            <div class="form-group">
                <label for="password">Password *</label>
                <input type="password" id="password" name="password" required minlength="6">
            </div>
            <button type="submit" class="btn">Create Account</button>
        </form>
        <div id="message"></div>
        <p>Already have an account? <a href="/login">Login here</a></p>
        <p><a href="/home">← Back to Home</a></p>
    </div>

    <script>
        async function handleSignup(event) {
            event.preventDefault();
            
            const formData = {
                username: document.getElementById('username').value,
                email: document.getElementById('email').value,
                first_name: document.getElementById('first_name').value,
                last_name: document.getElementById('last_name').value,
                password: document.getElementById('password').value
            };
            
            const messageDiv = document.getElementById('message');
            
            try {
                const response = await fetch('/users/register', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(formData)
                });
                
                if (response.ok) {
                    messageDiv.innerHTML = '<div class="success">Account created successfully! <a href="/login">Login here</a></div>';
                    document.getElementById('signupForm').reset();
                } else {
                    const error = await response.json();
                    messageDiv.innerHTML = `<div class="error">${error.detail}</div>`;
                }
            } catch (error) {
                messageDiv.innerHTML = '<div class="error">Signup error. Please try again.</div>';
            }
        }
    </script>
</body>
</html>
        """)


@app.get("/profile", response_class=HTMLResponse)
async def profile_page(request: Request, current_user: User = Depends(get_current_active_user)):
    """Serve the profile page (authenticated users only)"""
    try:
        if templates:
            return templates.TemplateResponse("profile.html", {"request": request, "user": current_user})
        else:
            # Fallback profile page with proper user data
            user_name = getattr(current_user, 'first_name', '') + ' ' + getattr(current_user, 'last_name', '')
            user_name = user_name.strip() or current_user.username
            user_role = getattr(current_user, 'role', 'user')
            user_email = getattr(current_user, 'email', 'Not set')
            user_created = getattr(current_user, 'created_at', datetime.utcnow())
            
            return HTMLResponse(content=f"""
<!DOCTYPE html>
<html>
<head>
    <title>Profile - Supercar Price Predictor</title>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        body {{ 
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; 
            margin: 0; 
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            color: #333;
        }}
        .container {{ 
            max-width: 1000px; 
            margin: 0 auto; 
            padding: 40px 20px;
        }}
        .profile-header {{
            background: white;
            padding: 30px;
            border-radius: 15px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            margin-bottom: 30px;
            text-align: center;
        }}
        .profile-avatar {{
            width: 100px;
            height: 100px;
            border-radius: 50%;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            margin: 0 auto 20px;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-size: 40px;
            font-weight: bold;
        }}
        .profile-name {{
            font-size: 28px;
            font-weight: bold;
            margin-bottom: 10px;
            color: #333;
        }}
        .profile-role {{
            background: {'#e74c3c' if user_role == 'admin' else '#3498db'};
            color: white;
            padding: 8px 16px;
            border-radius: 20px;
            display: inline-block;
            font-size: 14px;
            text-transform: uppercase;
            letter-spacing: 1px;
        }}
        .profile-cards {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 20px;
        }}
        .profile-card {{ 
            background: white; 
            padding: 30px; 
            border-radius: 15px; 
            box-shadow: 0 5px 15px rgba(0,0,0,0.1); 
        }}
        .card-title {{
            font-size: 20px;
            font-weight: bold;
            margin-bottom: 20px;
            color: #333;
            display: flex;
            align-items: center;
            gap: 10px;
        }}
        .info-item {{
            display: flex;
            justify-content: space-between;
            padding: 12px 0;
            border-bottom: 1px solid #f0f0f0;
        }}
        .info-item:last-child {{
            border-bottom: none;
        }}
        .info-label {{
            font-weight: 600;
            color: #666;
        }}
        .info-value {{
            color: #333;
        }}
        .btn {{ 
            display: inline-block; 
            padding: 12px 24px; 
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); 
            color: white; 
            text-decoration: none; 
            border-radius: 8px; 
            margin: 8px; 
            transition: transform 0.2s;
            border: none;
            cursor: pointer;
            font-size: 14px;
        }}
        .btn:hover {{ 
            transform: translateY(-2px); 
            box-shadow: 0 5px 15px rgba(102, 126, 234, 0.4);
        }}
        .btn-secondary {{
            background: #6c757d;
        }}
        .btn-danger {{
            background: #dc3545;
        }}
        .nav-bar {{
            background: rgba(255,255,255,0.1);
            backdrop-filter: blur(10px);
            padding: 15px 0;
            margin-bottom: 30px;
            border-radius: 10px;
        }}
        .nav-content {{
            max-width: 1000px;
            margin: 0 auto;
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 0 20px;
        }}
        .nav-brand {{
            color: white;
            font-size: 20px;
            font-weight: bold;
            text-decoration: none;
        }}
        .nav-links {{
            display: flex;
            gap: 20px;
        }}
        .nav-links a {{
            color: white;
            text-decoration: none;
            transition: opacity 0.2s;
        }}
        .nav-links a:hover {{
            opacity: 0.8;
        }}
        .stats-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
            gap: 15px;
            margin-top: 20px;
        }}
        .stat-item {{
            text-align: center;
            padding: 20px;
            background: #f8f9fa;
            border-radius: 10px;
        }}
        .stat-number {{
            font-size: 24px;
            font-weight: bold;
            color: #667eea;
        }}
        .stat-label {{
            font-size: 12px;
            color: #666;
            text-transform: uppercase;
            letter-spacing: 1px;
        }}
        @media (max-width: 768px) {{
            .container {{ padding: 20px 15px; }}
            .profile-cards {{ grid-template-columns: 1fr; }}
            .nav-content {{ flex-direction: column; gap: 15px; }}
            .nav-links {{ flex-wrap: wrap; justify-content: center; }}
        }}
    </style>
</head>
<body>
    <div class="nav-bar">
        <div class="nav-content">
            <a href="/" class="nav-brand">🏎️ Supercar Predictor</a>
            <div class="nav-links">
                <a href="/">🔮 Predictor</a>
                <a href="/home">🏠 Home</a>
                {'<a href="/admin">👑 Admin</a>' if user_role == 'admin' else ''}
                <a href="#" onclick="logout()">🚪 Logout</a>
            </div>
        </div>
    </div>

    <div class="container">
        <div class="profile-header">
            <div class="profile-avatar">
                {current_user.username[0].upper()}
            </div>
            <div class="profile-name">{user_name}</div>
            <div class="profile-role">{user_role}</div>
        </div>
        
        <div class="profile-cards">
            <div class="profile-card">
                <div class="card-title">
                    👤 Account Information
                </div>
                <div class="info-item">
                    <span class="info-label">Username</span>
                    <span class="info-value">{current_user.username}</span>
                </div>
                <div class="info-item">
                    <span class="info-label">Email</span>
                    <span class="info-value">{user_email}</span>
                </div>
                <div class="info-item">
                    <span class="info-label">Role</span>
                    <span class="info-value">{user_role.title()}</span>
                </div>
                <div class="info-item">
                    <span class="info-label">Member Since</span>
                    <span class="info-value">{user_created.strftime('%B %d, %Y') if hasattr(user_created, 'strftime') else 'Recently'}</span>
                </div>
            </div>
            
            <div class="profile-card">
                <div class="card-title">
                    📊 Your Stats
                </div>
                <div class="stats-grid">
                    <div class="stat-item">
                        <div class="stat-number" id="prediction-count">0</div>
                        <div class="stat-label">Predictions</div>
                    </div>
                    <div class="stat-item">
                        <div class="stat-number" id="favorite-count">0</div>
                        <div class="stat-label">Favorites</div>
                    </div>
                </div>
            </div>
            
            <div class="profile-card">
                <div class="card-title">
                    🚀 Quick Actions
                </div>
                <div style="text-align: center;">
                    <a href="/" class="btn">🔮 Price Predictor</a>
                    <a href="/docs" class="btn btn-secondary">📚 API Docs</a>
                    {'<a href="/admin" class="btn">👑 Admin Panel</a>' if user_role == 'admin' else ''}
                    <button onclick="logout()" class="btn btn-danger">🚪 Logout</button>
                </div>
            </div>
        </div>
    </div>

    <script>
        // Load user stats
        async function loadUserStats() {{
            try {{
                const token = localStorage.getItem('access_token');
                if (!token) return;
                
                const response = await fetch('/users/predictions', {{
                    headers: {{ 'Authorization': `Bearer ${{token}}` }}
                }});
                
                if (response.ok) {{
                    const predictions = await response.json();
                    document.getElementById('prediction-count').textContent = predictions.length;
                }}
            }} catch (error) {{
                console.log('Could not load user stats:', error);
            }}
        }}
        
        // Logout function
        function logout() {{
            localStorage.removeItem('access_token');
            window.location.href = '/login';
        }}
        
        // Load stats when page loads
        loadUserStats();
    </script>
</body>
</html>
            """)
    except HTTPException as e:
        if e.status_code == 401:
            # User not authenticated, redirect to login
            return RedirectResponse(url="/login", status_code=302)
        raise
    except Exception as e:
        print_colorful(f"❌ Profile page error: {str(e)} ❌", "red")
        return RedirectResponse(url="/login", status_code=302)

@app.get("/admin", response_class=HTMLResponse)
async def admin_page(request: Request, current_admin: User = Depends(get_admin_user)):
    """Serve the admin dashboard (admin users only)"""
    if templates:
        return templates.TemplateResponse("admin.html", {"request": request, "user": current_admin})
    else:
        # Fallback admin page
        return HTMLResponse(content=f"""
<!DOCTYPE html>
<html>
<head>
    <title>Admin Dashboard - Supercar Price Predictor</title>
    <style>
        body {{ font-family: Arial, sans-serif; margin: 40px; }}
        .container {{ max-width: 1000px; margin: 0 auto; }}
        .admin-card {{ background: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); margin-bottom: 20px; }}
        .btn {{ display: inline-block; padding: 10px 20px; background: #007bff; color: white; text-decoration: none; border-radius: 5px; margin: 5px; }}
    </style>
</head>
<body>
    <div class="container">
        <h1>👑 Admin Dashboard</h1>
        <p>Welcome, {current_admin.username}!</p>
        
        <div class="admin-card">
            <h2>System Status</h2>
            <p>Database: {'Connected' if get_database_status()['connection'] else 'In-Memory Fallback'}</p>
            <p>Server uptime: {int(time.time() - startup_time)} seconds</p>
        </div>
        
        <div class="admin-card">
            <h2>Quick Actions</h2>
            <a href="/docs" class="btn">📚 API Documentation</a>
            <a href="/health" class="btn">🩺 Health Check</a>
            <a href="/" class="btn">🔮 Price Predictor</a>
        </div>
    </div>
</body>
</html>
        """)

@app.get("/about", response_class=HTMLResponse)
async def about_page(request: Request):
    """Serve the about page"""
    if templates:
        return templates.TemplateResponse("about.html", {"request": request})
    else:
        return HTMLResponse(content="""
<!DOCTYPE html>
<html>
<head>
    <title>About - Supercar Price Predictor</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 40px; background: #f5f5f5; }
        .container { max-width: 800px; margin: 0 auto; background: white; padding: 40px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        .section { margin-bottom: 30px; }
        h1 { color: #007bff; }
        h2 { color: #333; border-bottom: 2px solid #007bff; padding-bottom: 10px; }
        .btn { display: inline-block; padding: 10px 20px; background: #007bff; color: white; text-decoration: none; border-radius: 5px; margin: 5px; }
    </style>
</head>
<body>
    <div class="container">
        <h1>🏎️ About Supercar Price Predictor</h1>
        
        <div class="section">
            <h2>Our Mission</h2>
            <p>We're revolutionizing supercar valuations with cutting-edge machine learning technology. Our platform provides accurate price predictions for luxury vehicles, helping collectors, dealers, and enthusiasts make informed decisions.</p>
        </div>
        
        <div class="section">
            <h2>How It Works</h2>
            <p>Our advanced AI model analyzes over 50 different factors including brand, model, year, mileage, condition, and market trends to provide precise price estimates. The system is trained on thousands of real supercar sales data points.</p>
        </div>
        
        <div class="section">
            <h2>Key Features</h2>
            <ul>
                <li>🎯 Accurate ML-powered predictions</li>
                <li>📊 Real-time market data comparison</li>
                <li>💾 Prediction history tracking</li>
                <li>🔒 Secure user accounts</li>
                <li>📱 Mobile-friendly interface</li>
                <li>🚀 Fast API responses</li>
            </ul>
        </div>
        
        <div class="section">
            <h2>Technology Stack</h2>
            <p>Built with Python, FastAPI, scikit-learn, and modern web technologies to deliver fast, reliable, and accurate predictions.</p>
        </div>
        
        <p><a href="/home" class="btn">← Back to Home</a> <a href="/" class="btn">Try Predictor</a></p>
    </div>
</body>
</html>
        """)
@app.get("/contact", response_class=HTMLResponse)
async def contact_page(request: Request):
    """Serve the contact page (public access)"""
    if templates:
        return templates.TemplateResponse("contact.html", {"request": request})
    else:
        # Fallback HTML if no templates
        return HTMLResponse(content="""
<!DOCTYPE html>
<html>
<head>
    <title>Contact Us - Supercar Price Predictor</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 40px; }
        .container { max-width: 800px; margin: 0 auto; }
        .form-group { margin-bottom: 20px; }
        label { display: block; margin-bottom: 5px; font-weight: bold; }
        input, textarea { width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px; box-sizing: border-box; }
        .btn { display: inline-block; padding: 10px 20px; background: #007bff; color: white; text-decoration: none; border-radius: 5px; border: none; cursor: pointer; }
        .btn:hover { background: #0056b3; }
        .message { padding: 15px; margin-top: 20px; border-radius: 5px; }
        .success { background-color: #d4edda; color: #155724; }
        .error { background-color: #f8d7da; color: #721c24; }
    </style>
</head>
<body>
    <div class="container">
        <h1>Contact Us</h1>
        <p>Have questions or feedback? We'd love to hear from you!</p>
        
        <form id="contactForm">
            <div class="form-group">
                <label for="name">Name</label>
                <input type="text" id="name" name="name" required>
            </div>
            <div class="form-group">
                <label for="email">Email</label>
                <input type="email" id="email" name="email" required>
            </div>
            <div class="form-group">
                <label for="subject">Subject</label>
                <input type="text" id="subject" name="subject" required>
            </div>
            <div class="form-group">
                <label for="message">Message</label>
                <textarea id="message" name="message" rows="6" required></textarea>
            </div>
            <button type="submit" class="btn">Send Message</button>
        </form>
        <div id="formMessage"></div>
        
        <div style="margin-top: 40px;">
            <h2>Contact Information</h2>
            <p><strong>Email:</strong> support@supercarpredictor.com</p>
            <p><strong>Phone:</strong> +1 (555) 123-4567</p>
            <p><strong>Address:</strong> 123 Supercar Avenue, Palo Alto, CA 94301, USA</p>
        </div>
        
        <div style="margin-top: 20px;">
            <a href="/home" style="color: #007bff; text-decoration: none;">← Back to Home</a>
        </div>
    </div>

    <script>
        document.getElementById('contactForm').addEventListener('submit', function(e) {
            e.preventDefault();
            
            const formData = {
                name: document.getElementById('name').value,
                email: document.getElementById('email').value,
                subject: document.getElementById('subject').value,
                message: document.getElementById('message').value
            };
            
            // In a real app, we would send this data to the server
            // For demo purposes, just show a success message
            document.getElementById('formMessage').innerHTML = 
                '<div class="message success">Your message has been sent! We will get back to you soon.</div>';
            
            // Reset form
            this.reset();
        });
    </script>
</body>
</html>
        """)
# ------------------------------
# Authentication API Routes
# ------------------------------

@app.post("/users/register", response_model=UserResponse)
async def register_user(user_data: UserCreate, db: Session = Depends(get_db)):
    """Register a new user"""
    try:
        # Check if username already exists
        if db is not None:
            existing_user = db.query(User).filter(User.username == user_data.username).first()
            if existing_user:
                raise HTTPException(status_code=400, detail="Username already registered")
            
            existing_email = db.query(User).filter(User.email == user_data.email).first()
            if existing_email:
                raise HTTPException(status_code=400, detail="Email already registered")
        
        # Create new user
        hashed_password = get_password_hash(user_data.password)
        
        if db is not None:
            # Use real database
            db_user = User(
                username=user_data.username,
                email=user_data.email,
                first_name=user_data.first_name,
                last_name=user_data.last_name,
                password_hash=hashed_password
            )
            
            db.add(db_user)
            db.commit()
            db.refresh(db_user)
            
            print_colorful(f"✅ New user registered in database: {db_user.username} ✅", "green")
            
            return UserResponse(
                id=db_user.id,
                username=db_user.username,
                email=db_user.email,
                first_name=db_user.first_name,
                last_name=db_user.last_name,
                role=db_user.role,
                is_active=db_user.is_active,
                created_at=db_user.created_at
            )
        else:
            # Use in-memory storage
            if user_data.username in IN_MEMORY_DATA.get("users", {}):
                raise HTTPException(status_code=400, detail="Username already registered")
            
            # Create in-memory user
            class InMemoryUser:
                def __init__(self, id, username, email, password_hash, first_name, last_name, role="user", is_active=True):
                    self.id = id
                    self.username = username
                    self.email = email
                    self.password_hash = password_hash
                    self.first_name = first_name
                    self.last_name = last_name
                    self.role = role
                    self.is_active = is_active
                    self.created_at = datetime.utcnow()
            
            memory_user = InMemoryUser(
                id=len(IN_MEMORY_DATA.get("users", {})) + 1,
                username=user_data.username,
                email=user_data.email,
                password_hash=hashed_password,
                first_name=user_data.first_name,
                last_name=user_data.last_name
            )
            
            if "users" not in IN_MEMORY_DATA:
                IN_MEMORY_DATA["users"] = {}
            
            IN_MEMORY_DATA["users"][user_data.username] = memory_user
            
            print_colorful(f"✅ New user registered in memory: {user_data.username} ✅", "green")
            
            return UserResponse(
                id=memory_user.id,
                username=memory_user.username,
                email=memory_user.email,
                first_name=memory_user.first_name,
                last_name=memory_user.last_name,
                role=memory_user.role,
                is_active=memory_user.is_active,
                created_at=memory_user.created_at
            )
        
    except HTTPException:
        raise
    except Exception as e:
        print_colorful(f"❌ Registration error: {str(e)} ❌", "red")
        raise HTTPException(status_code=500, detail="Registration failed")


@app.post("/users/token", response_model=Token)
async def login_user(response: Response, form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    """Authenticate user and return access token"""
    try:
        # Authenticate user
        user = authenticate_user(db, form_data.username, form_data.password)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect username or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        # Create access token
        access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
        access_token = create_access_token(
            data={"sub": user.username}, expires_delta=access_token_expires
        )
        
        # Set the token as a cookie
        response.set_cookie(
            key="auth_token",
            value=access_token,
            httponly=True,  # Not accessible via JavaScript
            max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            path="/",       # Available on all paths
            samesite="lax"  # Helps prevent CSRF attacks
        )
        
        print_colorful(f"✅ User logged in: {user.username} ✅", "green")
        
        return {
            "access_token": access_token,
            "token_type": "bearer"
        }
        
    except HTTPException:
        raise
    except Exception as e:
        print_colorful(f"❌ Login error: {str(e)} ❌", "red")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Login failed due to server error"
        )


@app.get("/users/me", response_model=UserResponse)
async def get_current_user_info(current_user: User = Depends(get_current_active_user)):
    """Get current user information"""
    return UserResponse(
        id=getattr(current_user, 'id', 0),
        username=current_user.username,
        email=getattr(current_user, 'email', ''),
        first_name=getattr(current_user, 'first_name', None),
        last_name=getattr(current_user, 'last_name', None),
        role=getattr(current_user, 'role', 'user'),
        is_active=getattr(current_user, 'is_active', True),
        created_at=getattr(current_user, 'created_at', datetime.utcnow())
    )


# ------------------------------
# User Predictions API Routes
# ------------------------------

@app.post("/users/predictions", response_model=None)
async def save_user_prediction(prediction_data: dict, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    """Save a prediction for the current user"""
    try:
        if db is None:
            raise HTTPException(status_code=500, detail="Database connection error")
        
        # Create prediction object
        db_prediction = Prediction(
            user_id=current_user.id,
            vehicle_brand=prediction_data.get("vehicle_brand"),
            vehicle_model=prediction_data.get("vehicle_model"),
            vehicle_year=prediction_data.get("vehicle_year"),
            predicted_price=prediction_data.get("predicted_price"),
            prediction_data=prediction_data.get("prediction_data", {})
        )
        
        # Add to database
        db.add(db_prediction)
        db.commit()
        db.refresh(db_prediction)
        
        return {"id": db_prediction.id, "message": "Prediction saved successfully"}
    except Exception as e:
        print_colorful(f"⚠️ Error saving prediction: {str(e)} ⚠️", "red")
        if "db_prediction" in locals() and hasattr(db_prediction, "id"):
            # If we have a prediction object but commit failed
            try:
                db.rollback()
            except:
                pass
            
        # Handle in-memory fallback
        if "users" not in IN_MEMORY_DATA:
            IN_MEMORY_DATA["users"] = {}
        if "predictions" not in IN_MEMORY_DATA:
            IN_MEMORY_DATA["predictions"] = []
            
        # Create in-memory prediction
        prediction_id = len(IN_MEMORY_DATA["predictions"]) + 1
        in_memory_prediction = {
            "id": prediction_id,
            "user_id": getattr(current_user, 'id', 0),
            "username": current_user.username,
            "vehicle_brand": prediction_data.get("vehicle_brand"),
            "vehicle_model": prediction_data.get("vehicle_model"),
            "vehicle_year": prediction_data.get("vehicle_year"),
            "predicted_price": prediction_data.get("predicted_price"),
            "prediction_data": prediction_data.get("prediction_data", {}),
            "created_at": datetime.utcnow()
        }
        
        IN_MEMORY_DATA["predictions"].append(in_memory_prediction)
        print_colorful(f"✅ Prediction saved to in-memory storage (ID: {prediction_id}) ✅", "green")
        
        return {"id": prediction_id, "message": "Prediction saved to in-memory storage"}


@app.get("/users/predictions", response_model=None)
async def get_user_predictions(current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    """Get all predictions for the current user"""
    try:
        if db is not None:
            # Try database first
            try:
                predictions = db.query(Prediction).filter(Prediction.user_id == current_user.id).all()
                if predictions:
                    # Convert ORM objects to dictionaries
                    return [
                        {
                            "id": p.id,
                            "vehicle_brand": p.vehicle_brand,
                            "vehicle_model": p.vehicle_model,
                            "vehicle_year": p.vehicle_year,
                            "predicted_price": p.predicted_price,
                            "prediction_data": p.prediction_data,
                            "created_at": p.created_at
                        } for p in predictions
                    ]
            except Exception as e:
                print_colorful(f"⚠️ Database prediction retrieval error: {str(e)} ⚠️", "yellow")
        
        # Fallback to in-memory storage
        if "predictions" in IN_MEMORY_DATA:
            # Filter by current user's username or id
            user_predictions = [
                p for p in IN_MEMORY_DATA["predictions"] 
                if p.get("username") == current_user.username or p.get("user_id") == getattr(current_user, 'id', 0)
            ]
            return user_predictions
        
        # No predictions found
        return []
    except Exception as e:
        print_colorful(f"⚠️ Error getting predictions: {str(e)} ⚠️", "red")
        return []


@app.delete("/users/predictions/{prediction_id}", response_model=None)
async def delete_user_prediction(prediction_id: int, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    """Delete a prediction for the current user"""
    try:
        if db is not None:
            # Try database first
            try:
                prediction = db.query(Prediction).filter(
                    Prediction.id == prediction_id,
                    Prediction.user_id == current_user.id
                ).first()
                
                if prediction:
                    db.delete(prediction)
                    db.commit()
                    return {"message": "Prediction deleted successfully"}
            except Exception as e:
                print_colorful(f"⚠️ Database prediction deletion error: {str(e)} ⚠️", "yellow")
        
        # Fallback to in-memory storage
        if "predictions" in IN_MEMORY_DATA:
            before_count = len(IN_MEMORY_DATA["predictions"])
            IN_MEMORY_DATA["predictions"] = [
                p for p in IN_MEMORY_DATA["predictions"] 
                if p.get("id") != prediction_id or 
                (p.get("username") != current_user.username and p.get("user_id") != getattr(current_user, 'id', 0))
            ]
            after_count = len(IN_MEMORY_DATA["predictions"])
            
            if before_count > after_count:
                return {"message": "Prediction deleted successfully"}
        
        # No prediction found
        return {"message": "Prediction not found or already deleted"}
    except Exception as e:
        print_colorful(f"⚠️ Error deleting prediction: {str(e)} ⚠️", "red")
        raise HTTPException(status_code=500, detail=f"Failed to delete prediction: {str(e)}")

@app.post("/users/logout")
async def logout_user(response: Response):
    """Logout user by clearing cookie"""
    response.delete_cookie(key="auth_token", path="/")
    return {"message": "Logged out successfully"}
# ------------------------------
# Prediction API Routes (Your Existing Ones)
# ------------------------------

@app.get("/health")
def health():
    ok = False
    try:
        ensure_pipeline()
        ok = True
    except Exception as e:
        return {"ok": False, "model_path": MODEL_PATH, "error": str(e)}
    
    db_status = get_database_status()
    return {
        "ok": ok, 
        "model_path": MODEL_PATH,
        "database": db_status
    }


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


@app.get("/encoding-map")
def encoding_map():
    """Return the one-hot encoding mapping for categorical features."""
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


@app.post("/predict", response_model=None)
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
        print_colorful(f"💰 Prediction: ${pred_price:,.2f}", "green")
        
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
    db_status = get_database_status()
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
        "database": db_status,
        "cache": {
            "brands_count": len(brands_models_cache) if brands_models_cache else 0,
        }
    }
    return stats

# If this module is run directly, start the server
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)