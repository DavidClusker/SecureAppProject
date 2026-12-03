
// Import required packages
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// Create Express application
const app = express();

// Set the server port
const PORT = 3000;

// Middleware to read form data and JSON
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Connect to SQLite database
const dbPath = path.join(__dirname, 'database', 'blog.db');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Database connection error:', err.message);
    } else {
        console.log('Connected to blog database!');
    }
});

// Enable foreign key relationships
db.run('PRAGMA foreign_keys = ON');

// Homepage route
app.get('/', (req, res) => {
    res.send(`
        <h1>Blog Management System</h1>
        <p>Welcome to my Blog Management System!</p>
        <p>Backend server is running successfully.</p>
    `);
});

// Test database route
app.get('/test-db', (req, res) => {
    db.all(
        "SELECT name FROM sqlite_master WHERE type='table'",
        [],
        (err, tables) => {
            if (err) {
                return res.status(500).send('Database error');
            }

            res.json(tables);
        }
    );
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
