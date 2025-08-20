# app/database.py
import os
import time
from sqlalchemy import create_engine, MetaData, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from dotenv import load_dotenv
import logging
from datetime import datetime

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Load environment variables
load_dotenv()

# Database connection URL
DATABASE_URL = os.getenv(
    "DATABASE_URL", 
    "mysql+pymysql://root@127.0.0.1:3306/supercar_app"
)

# In-memory storage for when DB is down
IN_MEMORY_DATA = {
    "users": {},
    "predictions": {},
    "contacts": []
}

# Pre-hashed passwords for test users
PASSWORD_HASHES = {
    "admin123": "$2b$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi",
    "test123": "$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW",
    "password": "$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW"
}

# User class for in-memory storage
class InMemoryUser:
    def __init__(self, id, username, email, password_hash, first_name, last_name, role, is_active=True):
        self.id = id
        self.username = username
        self.email = email
        self.password_hash = password_hash
        self.first_name = first_name
        self.last_name = last_name
        self.role = role
        self.is_active = is_active
        self.created_at = datetime.utcnow()
        self.updated_at = datetime.utcnow()

def create_in_memory_users():
    """Create in-memory users"""
    logger.info("Creating in-memory users...")
    
    # Clear existing users first
    IN_MEMORY_DATA["users"] = {}
    
    # Create admin user
    admin_user = InMemoryUser(
        id=1,
        username="admin",
        email="admin@supercar.com",
        password_hash=PASSWORD_HASHES["admin123"],
        first_name="Admin",
        last_name="User",
        role="admin"
    )
    IN_MEMORY_DATA["users"]["admin"] = admin_user
    
    # Create test user
    test_user = InMemoryUser(
        id=2,
        username="testuser",
        email="test@supercar.com",
        password_hash=PASSWORD_HASHES["test123"],
        first_name="Test",
        last_name="User",
        role="user"
    )
    IN_MEMORY_DATA["users"]["testuser"] = test_user
    
    # Create simple user for easy testing
    simple_user = InMemoryUser(
        id=3,
        username="user",
        email="user@supercar.com",
        password_hash=PASSWORD_HASHES["password"],
        first_name="Simple",
        last_name="User",
        role="user"
    )
    IN_MEMORY_DATA["users"]["user"] = simple_user
    
    logger.info(f"Created in-memory users: {list(IN_MEMORY_DATA['users'].keys())}")

# Try to create database engine
try:
    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        pool_recycle=3600,
        pool_size=5,
        max_overflow=10,
        pool_timeout=5,
        connect_args={"connect_timeout": 5}
    )
    
    # Test connection
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    logger.info("Database connection successful")
    using_real_database = True
    
except Exception as e:
    logger.error(f"Database connection failed: {e}")
    engine = None
    using_real_database = False

# Create session factory
if using_real_database and engine is not None:
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    logger.info("Using real database connection")
else:
    logger.warning("Using in-memory fallback for database operations")
    
    # Create dummy session for fallback
    class DummySession:
        def __init__(self):
            pass
            
        def query(self, model):
            model_name = getattr(model, "__tablename__", "users")
            return DummyQuery(model, model_name)
            
        def close(self):
            pass
            
        def commit(self):
            pass
            
        def rollback(self):
            pass
            
        def add(self, obj):
            collection_name = getattr(obj, "__tablename__", "users")
            if collection_name not in IN_MEMORY_DATA:
                IN_MEMORY_DATA[collection_name] = {}
                
            collection = IN_MEMORY_DATA[collection_name]
            
            if not hasattr(obj, "id") or obj.id is None:
                obj.id = len(collection) + 1
            
            if hasattr(obj, "username") and obj.username:
                collection[obj.username] = obj
            else:
                collection[obj.id] = obj
                
        def delete(self, obj):
            collection_name = getattr(obj, "__tablename__", "users")
            collection = IN_MEMORY_DATA.get(collection_name, {})
            
            if hasattr(obj, "username") and obj.username in collection:
                del collection[obj.username]
            elif hasattr(obj, "id") and obj.id in collection:
                del collection[obj.id]
        
        def refresh(self, obj):
            pass
    
    class DummyQuery:
        def __init__(self, model, model_name):
            self.model = model
            self.model_name = model_name
            self.filters = []
            
        def filter(self, condition):
            self.filters.append(condition)
            return self
            
        def order_by(self, order):
            return self
            
        def first(self):
            # Ensure users exist
            if self.model_name == "users" and not IN_MEMORY_DATA.get("users"):
                create_in_memory_users()
            
            collection = IN_MEMORY_DATA.get(self.model_name, {})
            
            if not self.filters:
                return next(iter(collection.values()), None)
            
            # Handle username filter
            for f in self.filters:
                if hasattr(f, "left") and hasattr(f, "right"):
                    if hasattr(f.left, "key"):
                        key = f.left.key
                        value = f.right.value if hasattr(f.right, "value") else f.right
                        
                        if key == "username" and value in collection:
                            return collection[value]
                        
                        for obj in collection.values():
                            if hasattr(obj, key) and getattr(obj, key) == value:
                                return obj
            
            return None
            
        def all(self):
            if self.model_name == "users" and not IN_MEMORY_DATA.get("users"):
                create_in_memory_users()
                
            collection = IN_MEMORY_DATA.get(self.model_name, {})
            return list(collection.values())
    
    SessionLocal = lambda: DummySession()

# Always create in-memory users as fallback
create_in_memory_users()

# Base class for models
Base = declarative_base()
metadata = MetaData()

# Database dependency
def get_db():
    if using_real_database and engine is not None:
        db = SessionLocal()
        try:
            db.execute(text("SELECT 1"))
            yield db
        except Exception as e:
            logger.error(f"Database operation failed: {e}")
            db.close()
            yield None
        finally:
            if db:
                db.close()
    else:
        if not IN_MEMORY_DATA.get("users"):
            create_in_memory_users()
        yield None

# Get database status
def get_database_status():
    if not engine or not using_real_database:
        return {
            "status": "error",
            "connection": False,
            "message": "Database connection failed - using fallback in-memory storage",
            "using_real_database": False,
            "in_memory_users": len(IN_MEMORY_DATA.get("users", {}))
        }
    
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {
            "status": "ok",
            "connection": True,
            "message": "Database connection successful",
            "using_real_database": True,
            "in_memory_users": len(IN_MEMORY_DATA.get("users", {}))
        }
    except Exception as e:
        return {
            "status": "error",
            "connection": False,
            "message": f"Database connection error: {str(e)}",
            "using_real_database": False,
            "in_memory_users": len(IN_MEMORY_DATA.get("users", {}))
        }

# Test function
if __name__ == "__main__":
    print("Testing database connection...")
    status = get_database_status()
    print(f"Status: {status}")
    print(f"In-memory users: {list(IN_MEMORY_DATA.get('users', {}).keys())}")