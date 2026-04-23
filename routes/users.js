const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const db = require('../models/db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'getprofit_secret_key_2024';

const storage = multer.diskStorage({
  destination: './public/uploads/',
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

const authenticate = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (e) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

router.post('/register', async (req, res) => {
  const { name, phone, email, password } = req.body;
  if (!name || !phone || !email || !password) {
    return res.status(400).json({ error: 'All fields required' });
  }
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    db.run(`INSERT INTO users (name, phone, email, password) VALUES (?, ?, ?, ?)`,
      [name, phone, email, hashedPassword],
      function(err) {
        if (err) {
          if (err.message.includes('UNIQUE')) {
            return res.status(400).json({ error: 'Phone or email already exists' });
          }
          return res.status(500).json({ error: 'Registration failed' });
        }
        res.json({ message: 'Registration successful', userId: this.lastID });
      });
  } catch (e) {
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/login', (req, res) => {
  const { phone, password } = req.body;
  db.get(`SELECT * FROM users WHERE phone = ?`, [phone], async (err, user) => {
    if (!user) return res.status(400).json({ error: 'User not found' });
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(400).json({ error: 'Invalid password' });
    const token = jwt.sign({ id: user.id, is_admin: user.is_admin }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, name: user.name, phone: user.phone, is_admin: user.is_admin, balance: user.balance } });
  });
});

router.post('/pay-registration', authenticate, upload.single('proof'), (req, res) => {
  const { amount, payment_code } = req.body;
  const proof = req.file ? '/uploads/' + req.file.filename : null;
  
  if (amount != 5000) return res.status(400).json({ error: 'Registration fee must be 5000 RWF' });
  if (payment_code !== '1261484') return res.status(400).json({ error: 'Invalid payment code' });
  
  db.run(`INSERT INTO payments (user_id, amount, payment_type, payment_code, proof_image, status) VALUES (?, ?, ?, ?, ?, 'pending')`,
    [req.user.id, amount, 'registration', payment_code, proof],
    function(err) {
      if (err) return res.status(500).json({ error: 'Payment record failed' });
      res.json({ message: 'Payment submitted. Awaiting approval.' });
    });
});

router.post('/withdraw', authenticate, (req, res) => {
  const { amount, phone } = req.body;
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Invalid amount' });
  
  db.get(`SELECT balance FROM users WHERE id = ?`, [req.user.id], (err, user) => {
    if (err || user.balance < amount) return res.status(400).json({ error: 'Insufficient balance' });
    
    db.run(`UPDATE users SET balance = balance - ? WHERE id = ?`, [amount, req.user.id]);
    db.run(`INSERT INTO withdrawals (user_id, amount, phone, status) VALUES (?, ?, ?, 'pending')`,
      [req.user.id, amount, phone || '']);
    res.json({ message: 'Withdrawal request submitted!' });
  });
});

router.get('/packages', (req, res) => {
  db.all(`SELECT * FROM packages`, [], (err, packages) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch packages' });
    res.json(packages);
  });
});

router.post('/buy-package', authenticate, upload.single('proof'), (req, res) => {
  const { package_id, payment_code } = req.body;
  const proof = req.file ? '/uploads/' + req.file.filename : null;
  
  db.get(`SELECT * FROM packages WHERE id = ?`, [package_id], (err, pkg) => {
    if (!pkg) return res.status(400).json({ error: 'Package not found' });
    
    if (payment_code !== '1261484') {
      return res.status(400).json({ error: 'Invalid payment code' });
    }
    
    db.run(`INSERT INTO payments (user_id, amount, payment_type, payment_code, proof_image, status) VALUES (?, ?, 'package', ?, ?, 'pending')`,
      [req.user.id, pkg.price, payment_code, proof],
      function(err) {
        if (err) return res.status(500).json({ error: 'Payment failed' });
        
        db.run(`INSERT INTO user_packages (user_id, package_id) VALUES (?, ?)`,
          [req.user.id, package_id]);
        
        res.json({ message: 'Package purchased successfully! Profit of ' + pkg.profit_amount + ' RWF will be credited in ' + pkg.duration_days + ' days.' });
      });
  });
});

router.get('/my-packages', authenticate, (req, res) => {
  db.all(`SELECT up.*, p.name, p.price, p.profit_amount, p.duration_days 
         FROM user_packages up 
         JOIN packages p ON up.package_id = p.id 
         WHERE up.user_id = ?`, 
    [req.user.id], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch packages' });
    res.json(rows);
  });
});

router.get('/my-payments', authenticate, (req, res) => {
  db.all(`SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC`, [req.user.id], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch payments' });
    res.json(rows);
  });
});

router.get('/my-withdrawals', authenticate, (req, res) => {
  db.all(`SELECT * FROM withdrawals WHERE user_id = ? ORDER BY created_at DESC`, [req.user.id], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch withdrawals' });
    res.json(rows);
  });
});

router.get('/balance', authenticate, (req, res) => {
  db.get(`SELECT balance, bonus_received, account_opened FROM users WHERE id = ?`, [req.user.id], (err, row) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch balance' });
    res.json(row);
  });
});

router.post('/deposit', authenticate, upload.single('proof'), (req, res) => {
  const { amount, payment_code } = req.body;
  const proof = req.file ? '/uploads/' + req.file.filename : null;
  
  if (!amount || parseInt(amount) <= 0) return res.status(400).json({ error: 'Invalid amount' });
  if (payment_code !== '1261484') return res.status(400).json({ error: 'Invalid payment code' });
  
  db.run(`INSERT INTO payments (user_id, amount, payment_type, payment_code, proof_image, status) VALUES (?, ?, 'deposit', ?, ?, 'approved')`,
    [req.user.id, amount, payment_code, proof],
    function(err) {
      if (err) return res.status(500).json({ error: 'Deposit failed' });
      db.run(`UPDATE users SET balance = balance + ? WHERE id = ?`, [amount, req.user.id]);
      res.json({ message: 'Deposit successful! ' + amount + ' RWF added to your balance.' });
    });
});

router.post('/buy-package-balance', authenticate, (req, res) => {
  const { package_id } = req.body;
  
  db.get(`SELECT * FROM packages WHERE id = ?`, [package_id], (err, pkg) => {
    if (!pkg) return res.status(400).json({ error: 'Package not found' });
    
    db.get(`SELECT balance, bonus_received FROM users WHERE id = ?`, [req.user.id], (err, user) => {
      if (user.balance < pkg.price) return res.status(400).json({ error: 'Insufficient balance' });
      
      db.run(`UPDATE users SET balance = balance - ? WHERE id = ?`, [pkg.price, req.user.id]);
      db.run(`INSERT INTO user_packages (user_id, package_id) VALUES (?, ?)`,
        [req.user.id, package_id]);
      db.run(`INSERT INTO payments (user_id, amount, payment_type, status) VALUES (?, ?, 'package', 'approved')`,
        [req.user.id, pkg.price]);
      
      if (user.bonus_received === 0) {
        db.run(`UPDATE users SET bonus_received = 1, balance = balance + 2000 WHERE id = ?`, [req.user.id]);
        res.json({ message: 'Package purchased! +2000 RWF BONUS Added! Profit of ' + pkg.profit_amount + ' RWF will be credited in ' + pkg.duration_days + ' days.' });
      } else {
        res.json({ message: 'Package purchased successfully! Profit of ' + pkg.profit_amount + ' RWF will be credited in ' + pkg.duration_days + ' days.' });
      }
    });
  });
});

router.get('/admin/users', authenticate, (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  db.all(`SELECT id, name, phone, email, balance, bonus_received, created_at FROM users`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch users' });
    res.json(rows);
  });
});

router.get('/admin/user-packages', authenticate, (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  db.all(`SELECT u.name, u.phone, p.name as package_name, p.price, p.profit_amount, up.purchase_date, up.status 
         FROM user_packages up 
         JOIN users u ON up.user_id = u.id 
         JOIN packages p ON up.package_id = p.id`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch data' });
    res.json(rows);
  });
});

router.get('/admin/payments', authenticate, (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  db.all(`SELECT u.name, u.phone, pay.amount, pay.payment_type, pay.payment_code, pay.status, pay.created_at 
         FROM payments pay 
         JOIN users u ON pay.user_id = u.id`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch payments' });
    res.json(rows);
  });
});

router.post('/admin/approve-payment', authenticate, (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  const { payment_id, user_id } = req.body;
  
  db.get(`SELECT amount, payment_type FROM payments WHERE id = ?`, [payment_id], (err, payment) => {
    if (err || !payment) return res.status(500).json({ error: 'Payment not found' });
    
    db.run(`UPDATE payments SET status = 'approved' WHERE id = ?`, [payment_id], (err) => {
      if (err) return res.status(500).json({ error: 'Update failed' });
      
      if (payment.payment_type === 'registration') {
        db.run(`UPDATE users SET bonus_received = 1, account_opened = 1, balance = balance + 2000 WHERE id = ?`, [user_id]);
      } else if (payment.payment_type === 'deposit') {
        db.run(`UPDATE users SET balance = balance + ? WHERE id = ?`, [payment.amount, user_id]);
      } else if (payment.payment_type === 'package') {
        db.run(`UPDATE users SET bonus_received = 1, balance = balance + 2000 WHERE id = ?`, [user_id]);
      }
      
      res.json({ message: 'Payment approved' });
    });
  });
});

router.get('/admin/withdrawals', authenticate, (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  db.all(`SELECT w.*, u.name, u.phone as user_phone FROM withdrawals w JOIN users u ON w.user_id = u.id`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Failed to fetch withdrawals' });
    res.json(rows);
  });
});

router.post('/admin/approve-withdrawal', authenticate, (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  const { withdrawal_id } = req.body;
  db.run(`UPDATE withdrawals SET status = 'approved' WHERE id = ?`, [withdrawal_id], (err) => {
    if (err) return res.status(500).json({ error: 'Update failed' });
    res.json({ message: 'Withdrawal approved' });
  });
});

router.post('/admin/give-bonus', authenticate, (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  const { user_id, amount } = req.body;
  if (!user_id || !amount || amount <= 0) return res.status(400).json({ error: 'Invalid amount' });
  db.run(`UPDATE users SET balance = balance + ? WHERE id = ?`, [amount, user_id], (err) => {
    if (err) return res.status(500).json({ error: 'Failed to give bonus' });
    db.run(`INSERT INTO payments (user_id, amount, payment_type, payment_code, status) VALUES (?, ?, 'bonus', 'ADMIN', 'approved')`,
      [user_id, amount]);
    res.json({ message: 'Bonus of ' + amount + ' RWF given to user!' });
  });
});

module.exports = router;