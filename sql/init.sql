-- Create database
CREATE DATABASE IF NOT EXISTS telegram_bot;
USE telegram_bot;

-- Admins table
CREATE TABLE IF NOT EXISTS admins (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL,
    password VARCHAR(255) NOT NULL
);

-- Example admin: username=bbmp_admin, password=admin123
INSERT INTO admins (username, password)
VALUES ('admin','admin123');

-- User data table
CREATE TABLE IF NOT EXISTS user_data (
    id INT AUTO_INCREMENT PRIMARY KEY,
    telegram_id BIGINT NOT NULL,
    ward VARCHAR(50),
    street VARCHAR(255),
    state VARCHAR(100),
    email VARCHAR(255),
    image_file_id VARCHAR(255),
    image_local_path VARCHAR(255),
    status ENUM('Pending','In Progress','Completed') DEFAULT 'Pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Sessions table for bot conversation persistence
CREATE TABLE IF NOT EXISTS sessions (
    telegram_id BIGINT PRIMARY KEY,
    stage VARCHAR(50),
    data TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
