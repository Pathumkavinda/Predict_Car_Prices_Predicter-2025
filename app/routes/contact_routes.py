# app/routes/contact_routes.py
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List

from ..database import get_db
from ..models import ContactSubmission, User
from ..user_schemas import ContactSubmissionCreate, ContactSubmissionResponse
from ..auth import get_admin_user

router = APIRouter(tags=["contact"])

# Submit contact form
@router.post("/contact", response_model=ContactSubmissionResponse, status_code=status.HTTP_201_CREATED)
def submit_contact_form(
    contact: ContactSubmissionCreate,
    db: Session = Depends(get_db)
):
    new_submission = ContactSubmission(
        name=contact.name,
        email=contact.email,
        subject=contact.subject,
        message=contact.message
    )
    
    db.add(new_submission)
    db.commit()
    db.refresh(new_submission)
    
    return new_submission

# Admin routes for managing contact submissions
@router.get("/admin/contact", response_model=List[ContactSubmissionResponse])
def get_contact_submissions(
    admin_user: User = Depends(get_admin_user),
    db: Session = Depends(get_db)
):
    submissions = db.query(ContactSubmission).order_by(ContactSubmission.created_at.desc()).all()
    return submissions

@router.put("/admin/contact/{submission_id}/mark-read", response_model=ContactSubmissionResponse)
def mark_submission_as_read(
    submission_id: int,
    admin_user: User = Depends(get_admin_user),
    db: Session = Depends(get_db)
):
    submission = db.query(ContactSubmission).filter(ContactSubmission.id == submission_id).first()
    
    if not submission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Submission not found"
        )
    
    submission.is_read = True
    db.commit()
    db.refresh(submission)
    
    return submission

@router.delete("/admin/contact/{submission_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_submission(
    submission_id: int,
    admin_user: User = Depends(get_admin_user),
    db: Session = Depends(get_db)
):
    submission = db.query(ContactSubmission).filter(ContactSubmission.id == submission_id).first()
    
    if not submission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Submission not found"
        )
    
    db.delete(submission)
    db.commit()
    
    return

# Admin routes for user management
@router.get("/admin/users", response_model=List[dict])
def get_all_users(
    admin_user: User = Depends(get_admin_user),
    db: Session = Depends(get_db)
):
    users = db.query(User).all()
    
    # Format response with additional info
    user_list = []
    for user in users:
        predictions_count = db.query(ContactSubmission).filter(
            ContactSubmission.email == user.email
        ).count()
        
        user_dict = {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "role": user.role,
            "created_at": user.created_at,
            "predictions_count": predictions_count
        }
        user_list.append(user_dict)
    
    return user_list

@router.put("/admin/users/{user_id}/toggle-admin", response_model=dict)
def toggle_admin_role(
    user_id: int,
    admin_user: User = Depends(get_admin_user),
    db: Session = Depends(get_db)
):
    # Prevent admin from demoting themselves
    if user_id == admin_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot change your own admin status"
        )
    
    user = db.query(User).filter(User.id == user_id).first()
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    # Toggle role
    user.role = "user" if user.role == "admin" else "admin"
    db.commit()
    
    return {
        "id": user.id,
        "username": user.username,
        "role": user.role,
        "message": f"User role updated to {user.role}"
    }

@router.delete("/admin/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: int,
    admin_user: User = Depends(get_admin_user),
    db: Session = Depends(get_db)
):
    # Prevent admin from deleting themselves
    if user_id == admin_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete your own account"
        )
    
    user = db.query(User).filter(User.id == user_id).first()
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    db.delete(user)
    db.commit()
    
    return