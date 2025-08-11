# app/fe_utils.py
import numpy as np
import pandas as pd

REFERENCE_DATE = pd.to_datetime("2025-01-01")

def process_service_date(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    if 'last_service_date' in df.columns:
        df['last_service_date'] = pd.to_datetime(df['last_service_date'], errors='coerce')
        df['service_year'] = df['last_service_date'].dt.year
        df['service_month'] = df['last_service_date'].dt.month
        # keep float to handle NaT
        df['months_since_service'] = ((REFERENCE_DATE - df['last_service_date']).dt.days / 30)
        df.drop(columns=['last_service_date'], inplace=True)
    return df

def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()

    # Power-to-weight ratio
    if {'horsepower', 'weight_kg'}.issubset(df.columns):
        df['power_to_weight'] = df['horsepower'] / df['weight_kg']

    # Luxury index (sum of present premium flags)
    luxury_bits = []
    for c in ['carbon_fiber_body', 'limited_edition', 'aero_package']:
        if c in df.columns:
            luxury_bits.append(df[c].fillna(0))
    if len(luxury_bits) > 0:
        df['luxury_index'] = np.sum(luxury_bits, axis=0)

    # Age & mileage per year
    if 'year' in df.columns:
        df['car_age'] = 2025 - df['year']
        if 'mileage' in df.columns:
            df['mileage_per_year'] = df['mileage'] / df['car_age'].replace(0, 1)

    # Damage impact
    if {'damage', 'damage_cost'}.issubset(df.columns):
        df.loc[df['damage'] == 0, 'damage_cost'] = 0
        df['damage_impact'] = df['damage'] * df['damage_cost']

    # Warranty value
    if {'has_warranty', 'warranty_years'}.issubset(df.columns):
        df['warranty_value'] = df['has_warranty'] * df['warranty_years'] * 5000

    # Performance score
    perf = []
    if 'horsepower' in df.columns:
        perf.append(df['horsepower'] * 0.5)
    if 'zero_to_60_s' in df.columns:
        df['acceleration_score'] = 100 - (df['zero_to_60_s'] * 10)
        perf.append(df['acceleration_score'])
    if 'top_speed_mph' in df.columns:
        perf.append(df['top_speed_mph'] * 0.2)
    if len(perf) > 0:
        df['performance_score'] = np.sum(perf, axis=0)

    return df

def apply_fe(df: pd.DataFrame) -> pd.DataFrame:
    df = process_service_date(df)
    df = engineer_features(df)
    return df
