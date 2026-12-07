
// Import required packages
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const session = require('express-session');
const crypto = require('crypto');
const helmet = require('helmet');

// Create Express application
const app = express();

// SECURE - HTTP security headers
app.use(helmet({
    contentSecurityPolicy: false,
    strictTransportSecurity: false,
    xFrameOptions: { action: 'deny' }
}));

// Set the server port
const PORT = 3000;

// Middleware to read form data and JSON
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// SECURE - Session management
app.use(session({
    secret: crypto.randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false,
        sameSite: 'strict',
        maxAge: 1000 * 60 * 30
    }
}));

// Serve frontend files from the frontend folder
app.use(express.static(path.join(__dirname, 'frontend')));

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

// SECURE - Logging and monitoring
function logSecurityEvent(userId, eventType, details, severity) {

    const timestamp = new Date().toISOString();

    // Real-time monitoring
    console.log(`[${timestamp}] [${severity}] ${eventType}: ${details}`);

    // Store security event in database
    db.run(
        `INSERT INTO SecurityLogs
         (user_id, event_type, details)
         VALUES (?, ?, ?)`,
        [userId, eventType, severity + ': ' + details],
        (err) => {
            if (err) {
                console.error('Security logging failed:', err.message);
            }
        }
    );
}

// Homepage route/register page
app.get('/', (req, res) => {
    res.redirect('/register.html');
});

// Test database route
/*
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
*/

const bcrypt = require('bcrypt');

// USER REGISTRATION ROUTE
app.post('/register', async (req, res) => {

    const { username, email, password } = req.body;

    // Check that all fields have been entered
    if (!username || !email || !password) {
        return res.status(400).send('All fields are required.');
    }

    // Remove unnecessary spaces
    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();

    // Validate username
    if (cleanUsername.length < 3 || cleanUsername.length > 30) {
        return res.status(400).send('Username must be between 3 and 30 characters.');
    }

    // Validate email format
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(cleanEmail)) {
        return res.status(400).send('Please enter a valid email address.');
    }

    // Validate password
    if (password.length < 8) {
        return res.status(400).send('Password must contain at least 8 characters.');
    }

    try {

        // Hash password using bcrypt
        const hashedPassword = await bcrypt.hash(password, 12);

        // Insert user into the database
        db.run(
            `INSERT INTO Users (username, email, password_hash)
             VALUES (?, ?, ?)`,
            [cleanUsername, cleanEmail, hashedPassword],
            function (err) {

                if (err) {

                    if (err.message.includes('UNIQUE constraint failed')) {
                        return res.status(409).send(
                            'Username or email is already registered.'
                        );
                    }

                    console.error(err.message);
                    return res.status(500).send('Registration failed.');
                }

                // Record successful registration in SecurityLogs
                logSecurityEvent(
                        this.lastID,
                        'REGISTRATION',
                        'New user registered',
                        'INFO'
                );

                res.send(`
                    <h1>Registration Successful!</h1>
                    <p>Your account has been created.</p>
                    <a href="/login.html">Go to Login</a>
                `);
            }
        );

    } catch (error) {
        console.error(error);
        res.status(500).send('An unexpected error occurred.');
    }

});

// USER LOGIN ROUTE
app.post('/login', async (req, res) => {

    const { username, password } = req.body;

    // Check that both fields have been entered
    if (!username || !password) {
        return res.status(400).send('Username and password are required.');
    }

    // Clean username/email input
    const loginInput = username.trim();

    //SQL injection attack input = ' OR '1'='1' --

    // Find user by username OR email
            const sql = `
                SELECT user_id, username, email, password_hash
                FROM Users
                WHERE username = ? COLLATE NOCASE
                OR email = ? COLLATE NOCASE
            `;

            db.get(sql, [loginInput, loginInput], async (err, user) => {

            // Check whether user exists
            //console.log('SQL query:', sql);
           // console.log('Database returned user:', user ? user.username : 'No user found');
            if (!user) {
                logSecurityEvent(
                    null,
                    'LOGIN_FAILED',
                    'Invalid login attempt',
                    'WARNING'
                );

                return res.status(401).send(
                    'Invalid username/email or password.'
                );
            }

            try {

                // Compare entered password with stored hash
                const passwordMatch = await bcrypt.compare(
                    password,
                    user.password_hash
                );

                // Reject incorrect password
                if (!passwordMatch) {

                    logSecurityEvent(
                        user.user_id,
                        'LOGIN_FAILED',
                        'Invalid login attempt',
                        'WARNING'
                    );

                    return res.status(401).send(
                        'Invalid username/email or password.'
                    );
                }

               /* // Record successful login
                db.run(
                    `INSERT INTO SecurityLogs
                     (user_id, event_type, details)
                     VALUES (?, ?, ?)`,
                    [user.user_id, 'LOGIN', 'Successful login']
                );
                */

               /* // Create user session
                req.session.userId = user.user_id;
                req.session.username = user.username;

                // Login successful
                req.session.save((err) => {

                if (err) {
                     return res.status(500).send('Unable to create login session.');
                    }

                    res.redirect('/dashboard');

                });*/
                // SECURE - Regenerate session after authentication
                req.session.regenerate((err) => {

                    if (err) {
                        return res.status(500).send(
                            'Unable to regenerate session.');
                    }

                    req.session.userId = user.user_id;
                    req.session.username = user.username;
                    // SECURE - Generate CSRF token
                    req.session.csrfToken = crypto.randomBytes(32).toString('hex');

                    req.session.save((err) => {

                        if (err) {
                            return res.status(500).send(
                                'Unable to create login session.');
                        }

                        // SECURE - Record successful login
                            logSecurityEvent(
                                user.user_id,
                                'LOGIN',
                                'Successful login',
                                'INFO'
                            );

                        res.redirect('/dashboard');
                    });
                });

            } catch (error) {
                console.error(error);
                res.status(500).send('An unexpected error occurred.');
            }
        }
    );

});

// CHECK LOGIN SESSION
app.get('/check-session', (req, res) => {

    if (req.session.userId) {

        res.set('Cache-Control', 'no-store');

        res.json({
            userId: req.session.userId,
            username: req.session.username,
             csrfToken: req.session.csrfToken
        });

    } else {

        res.status(401).json({
            message: 'You are not logged in.'
        });

    }

});

// USER LOGOUT ROUTE
app.post('/logout',verifyCsrfToken, (req, res) => {
    const userId = req.session.userId;

    req.session.destroy((err) => {

        if (err) {
            console.error('Logout error:', err);
            return res.status(500).send('Unable to log out.');
        }

        logSecurityEvent(
            userId,
            'LOGOUT',
            'Successful logout',
            'INFO'
        );

        res.clearCookie('connect.sid');

        res.send(`
            <h1>Logout Successful!</h1>
            <p>You have been safely logged out.</p>
            <a href="/login.html">Login Again</a>
        `);

    });

});

// MIDDLEWARE TO CHECK IF USER IS LOGGED IN
function requireLogin(req, res, next) {

    if (req.session && req.session.userId) {
        return next();
    }

     // SECURE - Record unauthorised access
    logSecurityEvent(
        null,
        'ACCESS_DENIED',
        'Unauthorised access to protected route',
        'WARNING'
    );

    return res.status(401).send(`
        <h1>Access Denied</h1>
        <p>You must log in to access this page.</p>
        <a href="/login.html">Go to Login</a>
    `);

}

// SECURE - Validate CSRF token
function verifyCsrfToken(req, res, next) {

    const token = req.body?.csrfToken ||
                  req.headers['x-csrf-token'];

    if (!req.session.csrfToken ||
        token !== req.session.csrfToken) {

            logSecurityEvent(
                req.session.userId,
                'CSRF_FAILED',
                'Invalid or missing CSRF token',
                'WARNING'
            );

        return res.status(403).send('Invalid CSRF token');
    }

    next();
}

// PROTECTED DASHBOARD ROUTE
app.get('/dashboard', requireLogin, (req, res) => {

    res.sendFile(path.join(__dirname, 'frontend', 'dashboard.html'));

});
// HTML output encoding function to prevent XSS
function escapeHTML(input) {
    return String(input)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;');
}
// SEARCH RESULTS PAGE
// INSECURE - REFLECTED XSS
app.get('/search', requireLogin, (req, res) => {
    // SECURE - Reflected XSS mitigation using output encoding
    const searchTerm = escapeHTML(req.query.q || '');

    res.send(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>Search Results</title>
        </head>
        <body>
            <h1>Search Results</h1>

            <p>Search results for: ${searchTerm}</p>

            <a href="/dashboard">Back to Dashboard</a>
        </body>
        </html>
    `);

});

// BLOG POST SEARCH ROUTE
app.get('/api/search', requireLogin, (req, res) => {

    const searchTerm = req.query.q;

    if (typeof searchTerm !== 'string' || !searchTerm.trim()) {
        return res.status(400).send('Please enter a search term.');
    }

    const sql = `
        SELECT post_id, title, content
        FROM Posts
        WHERE title LIKE ?
        OR content LIKE ?
    `;

    const searchPattern = '%' + searchTerm.trim() + '%';

    db.all(sql, [searchPattern, searchPattern], (err, posts) => {

        if (err) {
            console.error('Search database error:', err.message);
            return res.status(500).send('Unable to search blog posts.');
        }

        res.json({
            search: searchTerm,
            results: posts
        });

    });

});

// CREATE BLOG POST ROUTE
app.post('/create-post', requireLogin,verifyCsrfToken, (req, res) => {

    const { title, content } = req.body;

    const userId = req.session.userId;

    // Check that both fields have been entered
    if (
        typeof title !== 'string' ||
        typeof content !== 'string' ||
        !title.trim() ||
        !content.trim()
    ) {
        return res.status(400).send(
            'Title and content are required.'
        );
    }

    // Insert the new post into the database
    const sql = `
        INSERT INTO Posts (user_id, title, content)
        VALUES (?, ?, ?)
    `;

    db.run(sql, [userId, title.trim(), content.trim()], (err) => {

        if (err) {
            console.error('Create post error:', err.message);

            return res.status(500).send(
                'Unable to create blog post.'
            );
        }

        console.log('Blog post created successfully.');

        res.redirect('/dashboard');

    });

});

// RETRIEVE BLOG POSTS AND COMMENTS
app.get('/api/posts', requireLogin, (req, res) => {

    const sql = `
        SELECT Posts.post_id, Posts.title, Posts.content,
               Comments.content AS comment,
               Users.username
        FROM Posts
        LEFT JOIN Comments
        ON Posts.post_id = Comments.post_id
        LEFT JOIN Users
        ON Comments.user_id = Users.user_id
    `;

    db.all(sql, [], (err, posts) => {

        if (err) {
            return res.status(500).send('Database error');
        }

        res.json(posts);
    });
});

// SUBMIT COMMENT
app.post('/add-comment', requireLogin,verifyCsrfToken, (req, res) => {

    const { post_id, content } = req.body;
    const userId = req.session.userId;

    if (!post_id || typeof content !== 'string' || !content.trim()) {
        return res.status(400).send('Comment is required');
    }

    const sql = `
        INSERT INTO Comments (post_id, user_id, content)
        VALUES (?, ?, ?)
    `;

    db.run(sql, [post_id, userId, content.trim()], (err) => {

        if (err) {
            return res.status(500).send('Unable to add comment');
        }

        res.redirect('/dashboard');
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
