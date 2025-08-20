# app/user_schemas.py
from datetime import datetime
from typing import Optional, Dict, Any
from pydantic import BaseModel, EmailStr


# Token schemas
class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    username: Optional[str] = None


# User schemas
class UserBase(BaseModel):
    username: str
    email: str  # Using regular str instead of EmailStr for compatibility
    first_name: Optional[str] = None
    last_name: Optional[str] = None


class UserCreate(UserBase):
    password: str


class UserUpdate(BaseModel):
    email: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None


class UserResponse(UserBase):
    id: int
    role: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class PasswordChange(BaseModel):
    old_password: str
    new_password: str


# Contact schemas
class ContactBase(BaseModel):
    name: str
    email: str
    subject: str
    message: str


class ContactCreate(ContactBase):
    pass


class ContactResponse(ContactBase):
    id: int
    is_read: bool
    created_at: datetime

    class Config:
        from_attributes = True


# Prediction schemas for user management (different from ML prediction schemas)
class PredictionBase(BaseModel):
    vehicle_brand: str
    vehicle_model: str
    vehicle_year: int
    predicted_price: float
    prediction_data: Dict[str, Any]


class PredictionCreate(PredictionBase):
    pass


class PredictionResponse(PredictionBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True