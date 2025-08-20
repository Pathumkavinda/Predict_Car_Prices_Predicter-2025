# app/routes/user_routes.py
import logging
from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from datetime import timedelta
from typing import List, Optional
import traceback

from ..database import get_db, IN_MEMORY_DATA
from ..models import User, SavedPrediction, UserFavorite
from ..user_schemas import (
    UserCreate, UserResponse, UserUpdate, UserChangePassword,
    Token, SavedPredictionCreate, SavedPredictionResponse,
    UserFavoriteCreate, UserFavoriteResponse
)
from ..auth import (
    get_password_hash, authenticate_user, create_access_token,
    ACCESS_TOKEN_EXPIRE_MINUTES, get_current_active_user,
    verify_password
)

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

router = APIRouter(prefix="/users", tags=["users"])

# Register new user
@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(user: UserCreate, db: Session = Depends(get_db)):
    try:
        # Check if username already exists
        try:
            db_user = db.query(User).filter(User.username == user.username).first()
            if db_user:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Username already registered"
                )
        except Exception as e:
            logger.warning(f"Database error checking username: {e}")
            # Check in-memory users
            if user.username in IN_MEMORY_DATA.get("users", {}):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Username already registered"
                )
        
        # Check if email already exists
        try:
            db_user = db.query(User).filter(User.email == user.email).first()
            if db_user:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Email already registered"
                )
        except Exception as e:
            logger.warning(f"Database error checking email: {e}")
            # Check in-memory users
            for in_mem_user in IN_MEMORY_DATA.get("users", {}).values():
                if hasattr(in_mem_user, "email") and in_mem_user.email == user.email:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Email already registered"
                    )
        
        # Create new user
        hashed_password = get_password_hash(user.password)
        new_user = User(
            username=user.username,
            email=user.email,
            password_hash=hashed_password,
            first_name=user.first_name,
            last_name=user.last_name
        )
        
        try:
            # Try to add to database
            db.add(new_user)
            db.commit()
            db.refresh(new_user)
            logger.info(f"User {new_user.username} created in database")
        except Exception as e:
            logger.error(f"Database error creating user: {e}")
            # Add to in-memory storage as fallback
            IN_MEMORY_DATA.setdefault("users", {})[new_user.username] = new_user
            logger.info(f"User {new_user.username} created in-memory (database unavailable)")
        
        return new_user
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating user: {e}")
        logger.error(traceback.format_exc())
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while creating the user"
        )

# Login to get access token
@router.post("/token", response_model=Token)
def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    try:
        # Try to authenticate the user
        user = authenticate_user(db, form_data.username, form_data.password)
        
        if not user:
            # Authentication failed
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect username or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        # Create access token
        access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
        access_token = create_access_token(
            data={"sub": user.username},
            expires_delta=access_token_expires
        )
        
        logger.info(f"User {user.username} logged in successfully")
        return {"access_token": access_token, "token_type": "bearer"}
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Login error: {e}")
        logger.error(traceback.format_exc())
        
        # Special handling for database connection errors
        if "database" in str(e).lower() or "connection" in str(e).lower() or "operational" in str(e).lower():
            # Fallback to test user if database is down
            fallback_users = IN_MEMORY_DATA.get("users", {})
            
            # Check if username matches any fallback users
            fallback_user = fallback_users.get(form_data.username)
            
            if fallback_user and verify_password(form_data.password, fallback_user.password_hash):
                # Create access token for fallback user
                access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
                access_token = create_access_token(
                    data={"sub": fallback_user.username},
                    expires_delta=access_token_expires
                )
                
                logger.info(f"User {fallback_user.username} logged in using fallback authentication")
                return {"access_token": access_token, "token_type": "bearer"}
        
        # Re-raise the exception if fallback fails
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication failed",
            headers={"WWW-Authenticate": "Bearer"},
        )

# Get current user
@router.get("/me", response_model=UserResponse)
def read_users_me(current_user: User = Depends(get_current_active_user)):
    return current_user

# Update current user
@router.put("/me", response_model=UserResponse)
def update_user(user_update: UserUpdate, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    try:
        # Update user fields
        if user_update.email is not None:
            current_user.email = user_update.email
        if user_update.first_name is not None:
            current_user.first_name = user_update.first_name
        if user_update.last_name is not None:
            current_user.last_name = user_update.last_name
        
        try:
            # Try to update in database
            db.commit()
            logger.info(f"User {current_user.username} updated in database")
        except Exception as e:
            logger.error(f"Database error updating user: {e}")
            # Update in-memory storage as fallback
            IN_MEMORY_DATA.setdefault("users", {})[current_user.username] = current_user
            logger.info(f"User {current_user.username} updated in-memory (database unavailable)")
        
        return current_user
    except Exception as e:
        logger.error(f"Error updating user: {e}")
        logger.error(traceback.format_exc())
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while updating the user"
        )

# Change password
@router.put("/password", status_code=status.HTTP_200_OK)
def change_password(password_change: UserChangePassword, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    try:
        # Verify old password
        if not verify_password(password_change.old_password, current_user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Incorrect password"
            )
        
        # Update password
        current_user.password_hash = get_password_hash(password_change.new_password)
        
        try:
            # Try to update in database
            db.commit()
            logger.info(f"Password changed for user {current_user.username} in database")
        except Exception as e:
            logger.error(f"Database error changing password: {e}")
            # Update in-memory storage as fallback
            IN_MEMORY_DATA.setdefault("users", {})[current_user.username] = current_user
            logger.info(f"Password changed for user {current_user.username} in-memory (database unavailable)")
        
        return {"message": "Password changed successfully"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error changing password: {e}")
        logger.error(traceback.format_exc())
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while changing the password"
        )

# Get saved predictions
@router.get("/predictions", response_model=List[SavedPredictionResponse])
def get_saved_predictions(current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    try:
        # Try to get from database
        try:
            predictions = db.query(SavedPrediction).filter(SavedPrediction.user_id == current_user.id).all()
            logger.info(f"Retrieved {len(predictions)} predictions for user {current_user.username} from database")
            return predictions
        except Exception as e:
            logger.error(f"Database error getting predictions: {e}")
            # Use in-memory as fallback
            fallback_predictions = []
            for prediction in IN_MEMORY_DATA.get("predictions", {}).values():
                if hasattr(prediction, "user_id") and prediction.user_id == current_user.id:
                    fallback_predictions.append(prediction)
            
            logger.info(f"Retrieved {len(fallback_predictions)} predictions for user {current_user.username} from in-memory")
            return fallback_predictions or []
    except Exception as e:
        logger.error(f"Error getting saved predictions: {e}")
        logger.error(traceback.format_exc())
        # Return empty list instead of error to be more resilient
        return []

# Save prediction
@router.post("/predictions", response_model=SavedPredictionResponse, status_code=status.HTTP_201_CREATED)
def save_prediction(prediction: SavedPredictionCreate, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    try:
        # Create new prediction
        new_prediction = SavedPrediction(
            user_id=current_user.id,
            brand=prediction.brand,
            model=prediction.model,
            year=prediction.year,
            predicted_price=prediction.predicted_price,
            details=prediction.details
        )
        
        try:
            # Try to add to database
            db.add(new_prediction)
            db.commit()
            db.refresh(new_prediction)
            logger.info(f"Prediction saved for user {current_user.username} in database")
        except Exception as e:
            logger.error(f"Database error saving prediction: {e}")
            # Add to in-memory storage as fallback
            import uuid
            import datetime
            new_prediction.id = str(uuid.uuid4())
            new_prediction.created_at = datetime.datetime.now()
            IN_MEMORY_DATA.setdefault("predictions", {})[new_prediction.id] = new_prediction
            logger.info(f"Prediction saved for user {current_user.username} in-memory (database unavailable)")
        
        return new_prediction
    except Exception as e:
        logger.error(f"Error saving prediction: {e}")
        logger.error(traceback.format_exc())
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while saving the prediction"
        )

# Delete prediction
@router.delete("/predictions/{prediction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_prediction(prediction_id: str, current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    try:
        # Try to get from database
        try:
            prediction = db.query(SavedPrediction).filter(
                SavedPrediction.id == prediction_id,
                SavedPrediction.user_id == current_user.id
            ).first()
            
            if prediction:
                db.delete(prediction)
                db.commit()
                logger.info(f"Prediction {prediction_id} deleted for user {current_user.username} from database")
                return
        except Exception as e:
            logger.error(f"Database error deleting prediction: {e}")
        
        # Try in-memory as fallback
        if prediction_id in IN_MEMORY_DATA.get("predictions", {}):
            prediction = IN_MEMORY_DATA["predictions"].pop(prediction_id)
            logger.info(f"Prediction {prediction_id} deleted for user {current_user.username} from in-memory")
            return
        
        # If not found in either storage
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Prediction not found"
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error deleting prediction: {e}")
        logger.error(traceback.format_exc())
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="An error occurred while deleting the prediction"
        )

# User favorites
@router.get("/favorites", response_model=List[UserFavoriteResponse])
def get_favorites(current_user: User = Depends(get_current_active_user), db: Session = Depends(get_db)):
    try:
        # Try to get from database
        try:
            favorites = db.query(UserFavorite).filter(UserFavorite.user_id == current_user.id).all()
            logger.info(f"Retrieved {len(favorites)} favorites for user {current_user.username} from database")
            return favorites
        except Exception as e:
            logger.error(f"Database error getting favorites: {e}")
            # Use in-memory as fallback
            fallback_favorites = []
            for favorite in IN_MEMORY_DATA.get("favorites", {}).values():
                if hasattr(favorite, "user_id") and favorite.user_id == current_user.id:
                    fallback_favorites.append(favorite)
            
            logger.info(f"Retrieved {len(fallback_favorites)} favorites for user {current_user.username} from in-memory")
            return fallback_favorites or []
    except Exception as e:
        logger.error(f"Error getting favorites: {e}")
        logger.error(traceback.format_exc())
        # Return empty list instead of error to be more resilient
        return []