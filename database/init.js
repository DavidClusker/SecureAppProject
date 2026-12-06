
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Create the database file
const dbPath = path.join(__dirname, 'blog.db');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error connecting to database:', err.message);
    } else {
        console.log('Connected to SQLite database successfully!');
    }
});

// Enable foreign key relationships
db.run('PRAGMA foreign_keys = ON');

// Create the Users, Posts and SecurityLogs tables
db.serialize(() => {

    // USERS TABLE
    db.run(`
        CREATE TABLE IF NOT EXISTS Users (
            user_id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // POSTS TABLE
    db.run(`
        CREATE TABLE IF NOT EXISTS Posts (
            post_id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (user_id)
            REFERENCES Users(user_id)
            ON DELETE CASCADE
        )
    `);

     // COMMENTS TABLE
    db.run(`
        CREATE TABLE IF NOT EXISTS Comments (
            comment_id INTEGER PRIMARY KEY AUTOINCREMENT,
            post_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            content TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (post_id)
            REFERENCES Posts(post_id)
            ON DELETE CASCADE,

            FOREIGN KEY (user_id)
            REFERENCES Users(user_id)
            ON DELETE CASCADE
        )
    `);

    // SECURITY LOGS TABLE
    db.run(`
        CREATE TABLE IF NOT EXISTS SecurityLogs (
            log_id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            event_type TEXT NOT NULL,
            ip_address TEXT,
            details TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (user_id)
            REFERENCES Users(user_id)
            ON DELETE SET NULL
        )
    `);

    // Create indexes to improve searching
    db.run(`
        CREATE INDEX IF NOT EXISTS idx_posts_user
        ON Posts(user_id)
    `);

    db.run(`
        CREATE INDEX IF NOT EXISTS idx_logs_user
        ON SecurityLogs(user_id)
    `);

    console.log('Database tables created successfully!');
});

// Close database connection
db.close((err) => {
    if (err) {
        console.error('Error closing database:', err.message);
    } else {
        console.log('Database connection closed.');
    }
});
