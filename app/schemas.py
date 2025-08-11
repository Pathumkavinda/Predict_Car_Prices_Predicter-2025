# app/schemas.py
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field

class PredictRequest(BaseModel):
    # Raw columns from the dataset (all optional for flexibility)
    id: Optional[int] = None
    year: Optional[int] = None
    brand: Optional[str] = None
    model: Optional[str] = None
    color: Optional[str] = None
    carbon_fiber_body: Optional[int] = Field(default=None, description="0/1")
    engine_config: Optional[str] = None
    horsepower: Optional[float] = None
    torque: Optional[float] = None
    weight_kg: Optional[float] = None
    zero_to_60_s: Optional[float] = None
    top_speed_mph: Optional[float] = None
    num_doors: Optional[int] = None
    transmission: Optional[str] = None
    drivetrain: Optional[str] = None
    market_region: Optional[str] = None
    mileage: Optional[float] = None
    num_owners: Optional[int] = None
    interior_material: Optional[str] = None
    brake_type: Optional[str] = None
    tire_brand: Optional[str] = None
    aero_package: Optional[int] = Field(default=None, description="0/1")
    limited_edition: Optional[int] = Field(default=None, description="0/1")
    has_warranty: Optional[int] = Field(default=None, description="0/1")
    warranty_years: Optional[float] = None
    last_service_date: Optional[str] = Field(default=None, description="YYYY-MM-DD")
    service_history: Optional[str] = None
    non_original_parts: Optional[int] = None
    damage: Optional[int] = Field(default=None, description="0/1")
    damage_cost: Optional[float] = None
    damage_type: Optional[str] = None

class PredictBatchRequest(BaseModel):
    items: List[PredictRequest]

class PredictResponse(BaseModel):
    id: Optional[int] = None
    price: float

class ModelInfoResponse(BaseModel):
    numerical_cols: List[str]
    categorical_cols: List[str]
    feature_names_after_preprocessing: List[str]
