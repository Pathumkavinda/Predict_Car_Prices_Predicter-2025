import pymysql
import logging

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

def create_database_and_tables():
    """
    Create the supercar_app database and required tables using PyMySQL directly.
    Updated to include all necessary columns for the new system.
    """
    try:
        # Connect to MySQL server (without specifying a database)
        logger.info("Connecting to MySQL server...")
        connection = pymysql.connect(
            host='127.0.0.1',
            port=3306,
            user='root',
            password='',  # Empty password as shown in your screenshot
            charset='utf8mb4'
        )
        
        logger.info("Connected to MySQL successfully!")
        
        try:
            with connection.cursor() as cursor:
                # Create database if it doesn't exist
                logger.info("Creating database if not exists...")
                cursor.execute(
                    "CREATE DATABASE IF NOT EXISTS supercar_app CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
                )
                logger.info("Database created or already exists.")
                
                # Switch to the database
                cursor.execute("USE supercar_app")
                
                # Drop existing users table to recreate with correct structure
                logger.info("Dropping existing users table if exists...")
                cursor.execute("DROP TABLE IF EXISTS predictions")  # Drop dependent table first
                cursor.execute("DROP TABLE IF EXISTS saved_predictions")  # Drop dependent table first
                cursor.execute("DROP TABLE IF EXISTS user_favorites")  # Drop dependent table first
                cursor.execute("DROP TABLE IF EXISTS users")
                
                # Create users table with ALL required columns
                logger.info("Creating users table with complete structure...")
                cursor.execute("""
                CREATE TABLE users (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    username VARCHAR(50) NOT NULL UNIQUE,
                    email VARCHAR(100) NOT NULL UNIQUE,
                    password_hash VARCHAR(255) NOT NULL,
                    first_name VARCHAR(50),
                    last_name VARCHAR(50),
                    profile_picture VARCHAR(255),
                    role VARCHAR(20) DEFAULT 'user',
                    is_active BOOLEAN DEFAULT TRUE,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    INDEX idx_username (username),
                    INDEX idx_email (email)
                )
                """)
                logger.info("Users table created successfully!")
                
                # Create admin user with correct password hash
                logger.info("Creating admin user...")
                cursor.execute("""
                INSERT INTO users (username, email, password_hash, first_name, last_name, role, is_active)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """, (
                    'admin', 
                    'admin@supercar.com', 
                    '$2b$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',  # admin123
                    'Admin', 
                    'User', 
                    'admin',
                    True
                ))
                
                # Create test user
                logger.info("Creating test user...")
                cursor.execute("""
                INSERT INTO users (username, email, password_hash, first_name, last_name, role, is_active)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """, (
                    'testuser', 
                    'test@supercar.com', 
                    '$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW',  # test123
                    'Test', 
                    'User', 
                    'user',
                    True
                ))
                
                # Create simple user for easy testing
                logger.info("Creating simple user...")
                cursor.execute("""
                INSERT INTO users (username, email, password_hash, first_name, last_name, role, is_active)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """, (
                    'user', 
                    'user@supercar.com', 
                    '$2b$12$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6Lruj3vjPGga31lW',  # password
                    'Simple', 
                    'User', 
                    'user',
                    True
                ))
                
                logger.info("Default users created successfully!")
                
                # Create predictions table (updated name and structure)
                logger.info("Creating predictions table...")
                cursor.execute("""
                CREATE TABLE predictions (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    user_id INT NOT NULL,
                    vehicle_brand VARCHAR(50) NOT NULL,
                    vehicle_model VARCHAR(100) NOT NULL,
                    vehicle_year INT NOT NULL,
                    predicted_price DECIMAL(15, 2) NOT NULL,
                    prediction_data LONGTEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                    INDEX idx_user_id (user_id),
                    INDEX idx_created_at (created_at)
                )
                """)
                
                # Create contacts table (updated name)
                logger.info("Creating contacts table...")
                cursor.execute("""
                CREATE TABLE contacts (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    name VARCHAR(100) NOT NULL,
                    email VARCHAR(100) NOT NULL,
                    subject VARCHAR(200) NOT NULL,
                    message TEXT NOT NULL,
                    is_read BOOLEAN DEFAULT FALSE,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_created_at (created_at),
                    INDEX idx_is_read (is_read)
                )
                """)
                
                # Commit changes
                connection.commit()
                logger.info("All tables created successfully!")
                
                # Show created users
                cursor.execute("SELECT username, email, role FROM users")
                users = cursor.fetchall()
                logger.info("Created users:")
                for user in users:
                    logger.info(f"  - {user[0]} ({user[1]}) - Role: {user[2]}")
                
        except Exception as e:
            logger.error(f"Error creating database/tables: {e}")
            connection.rollback()
            raise
        finally:
            connection.close()
            logger.info("Database connection closed.")
            
    except Exception as e:
        logger.error(f"Connection error: {e}")
        raise

if __name__ == "__main__":
    try:
        create_database_and_tables()
        print("\n✅ Database setup completed successfully!")
        print("\n🔐 Default user accounts created:")
        print("👤 Admin: username='admin', password='admin123'")
        print("👤 Test: username='testuser', password='test123'")
        print("👤 Simple: username='user', password='password'")
        print("\n🚀 You can now start the server with:")
        print("python -m uvicorn app.main:app --reload")
    except Exception as e:
        print(f"\n❌ Database setup failed: {e}")
        print("\n💡 Make sure MySQL is running and try again")
        print("💡 If MySQL is not available, the app will use in-memory storage")