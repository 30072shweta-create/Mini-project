require('dotenv').config();
const express = require('express');
const session = require('express-session');
const pool = require('./db'); // mysql2 pool
const path = require('path');
const nodemailer = require('nodemailer');
const axios = require('axios');

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../frontend'));
const PORT = process.env.DASHBOARD_PORT || 3000;

// ===== Mail Transporter =====
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// ===== Middleware =====
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
    session({
        secret: process.env.SESSION_SECRET || 'supersecret',
        resave: false,
        saveUninitialized: false,
        cookie: { maxAge: 2 * 60 * 60 * 1000 } // 2 hours
    })
);

// ===== Serve frontend static files =====
app.use(express.static(path.join(__dirname, '../frontend')));

// ===== ✅ Serve uploaded images from bot/uploads folder =====
app.use('/uploads', express.static(path.join(__dirname, '../bot/uploads')));

// ===== Auth Middleware =====
function ensureLoggedIn(req, res, next) {
    if (!req.session.user) {
        if (req.originalUrl.endsWith('.html')) {
            return res.redirect('/index.html');
        }
        return res.status(401).json({ success: false, msg: 'Not logged in' });
    }
    next();
}

// ===== ROUTES =====

// Redirect root to login page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ===== LOGIN =====
app.post('/login', async (req, res) => {
    const { username, ward, password } = req.body;

    if (!username || !ward || !password) {
        return res.json({ success: false, msg: 'All fields are required' });
    }

    if (ward !== 'all' && !/^\d+$/.test(ward)) {
        return res.json({ success: false, msg: 'Ward must be numeric or "all"' });
    }

    try {
        const [rows] = await pool.execute(
            'SELECT * FROM admins WHERE username = ? AND password = ? LIMIT 1',
            [username, password]
        );

        if (rows.length === 0) {
            return res.json({ success: false, msg: 'Invalid username or password' });
        }

        req.session.user = { username, ward };
        res.json({ success: true });
    } catch (err) {
        console.error('❌ Login error:', err);
        res.json({ success: false, msg: 'Server error' });
    }
});

// ===== LOGOUT =====
app.get('/logout', (req, res) => {
    req.session.destroy(err => {
        if (err) console.error('❌ Logout error:', err);
        res.redirect('/index.html');
    });
});

// ===== DASHBOARD =====
app.get('/dashboard.html', ensureLoggedIn, (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/dashboard.html'));
});

// ===== FETCH REPORTS =====
app.get('/reports', ensureLoggedIn, async (req, res) => {
    const ward = req.session.user.ward;
    try {
        let sql = 'SELECT * FROM user_data';
        const params = [];

        if (ward !== 'all') {
            sql += ' WHERE ward = ?';
            params.push(ward);
        }

        const [rows] = await pool.execute(sql, params);
        res.json({ success: true, data: rows, msg: rows.length ? '' : 'No records found' });
    } catch (err) {
        console.error('❌ Reports fetch error:', err);
        res.json({ success: false, msg: 'Server error' });
    }
});

// ===== UPDATE REPORT STATUS (with Email Notification) =====
app.post('/update-status', ensureLoggedIn, async (req, res) => {
    const { id, status } = req.body;

    if (!id || !status) {
        return res.json({ success: false, msg: 'ID and status required' });
    }

    try {
        const [rows] = await pool.execute('SELECT * FROM user_data WHERE id = ?', [id]);
        if (rows.length === 0) {
            return res.json({ success: false, msg: 'Record not found' });
        }

        const report = rows[0];
        await pool.execute('UPDATE user_data SET status = ? WHERE id = ?', [status, id]);

        // === Send email if status is 'Completed' ===
        if (status.toLowerCase() === 'completed' && report.email) {
            const mailOptions = {
                from: process.env.EMAIL_USER,
                to: report.email,
                subject: 'Your Report Has Been Resolved ✅',
                text: `Hello ${report.name || 'Citizen'},\n\nThank you for reporting the pothole issue.\nWe’re glad to inform you that the reported work has been completed.\n\nWe appreciate your effort in helping us make our area safer and better.\n\n— City Maintenance Team`
            };

            try {
                await transporter.sendMail(mailOptions);
                console.log(`📧 Email sent successfully to ${report.email}`);
            } catch (emailErr) {
                console.error('❌ Failed to send email:', emailErr);
            }
        }

        res.json({ success: true, msg: 'Status updated successfully' });
    } catch (err) {
        console.error('❌ Update status error:', err);
        res.json({ success: false, msg: 'Server error' });
    }
});

// ===== ANALYZE POTHOLE =====
app.post('/analyze', ensureLoggedIn, async (req, res) => {
    const { image_path } = req.body;

    if (!image_path) {
        return res.json({ success: false, msg: 'Image path required' });
    }

    try {
        // Fetch citizen details from database
        const filename = image_path.split('/').pop().split('\\').pop(); // Extract filename
        const [rows] = await pool.execute(
            'SELECT email, ward, street, state FROM user_data WHERE image_local_path LIKE ? LIMIT 1',
            [`%${filename}`]
        );

        let citizenDetails = { email: 'N/A', ward: 'N/A', street: 'N/A', state: 'N/A' };
        if (rows.length > 0) {
            citizenDetails = rows[0];
        }

        // Send request to Flask AI server
        const flaskResponse = await axios.post('http://localhost:5000/analyze', {
            image_path: image_path
        });

        if (flaskResponse.data.status === 'success') {
            // Render the analysis result page
            res.render('analysisResult', {
                original_image: `/uploads/${image_path.split('/').pop()}`,
                depth_image: `http://localhost:5000/output/${flaskResponse.data.depth_image}`,
                depth_cm: flaskResponse.data.depth_cm,
                width_cm: flaskResponse.data.width_cm,
                height_cm: flaskResponse.data.height_cm,
                severity: flaskResponse.data.severity,
                email: citizenDetails.email,
                ward: citizenDetails.ward,
                street: citizenDetails.street,
                state: citizenDetails.state
            });
        } else {
            res.json({ success: false, msg: 'AI analysis failed' });
        }
    } catch (err) {
        console.error('❌ Analyze error:', err);
        res.json({ success: false, msg: 'Server error' });
    }
});

// ===== 404 FALLBACK =====
app.use((req, res) => {
    res.status(404).sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ===== START SERVER =====
app.listen(PORT, () => {
    console.log(`🚀 Dashboard backend running at: http://localhost:${PORT}`);
});
