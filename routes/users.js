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
    const result = await db.query(
      `INSERT INTO users (name, phone, email, password) VALUES ($1, $2, $3, $4) RETURNING id`,
      [name, phone, email, hashedPassword]
    );
    res.json({ message: 'Registration successful', userId: result.rows[0].id });
  } catch (e) {
    if (e.code === '23505') {
      return res.status(400).json({ error: 'Phone or email already exists' });
    }
    res.status(500).json({ error: 'Registration failed' });
  }
});

router.post('/login', async (req, res) => {
  const { phone, password } = req.body;
  const { rows } = await db.query(`SELECT * FROM users WHERE phone = $1`, [phone]);
  const user = rows[0];
  if (!user) return res.status(400).json({ error: 'User not found' });
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(400).json({ error: 'Invalid password' });
  const token = jwt.sign({ id: user.id, is_admin: user.is_admin }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, phone: user.phone, is_admin: user.is_admin, balance: user.balance } });
});

router.post('/pay-registration', authenticate, upload.single('proof'), async (req, res) => {
  const { amount, payment_code } = req.body;
  const proof = req.file ? '/uploads/' + req.file.filename : null;
  
  if (amount != 5000) return res.status(400).json({ error: 'Registration fee must be 5000 RWF' });
  if (payment_code !== '1261484') return res.status(400).json({ error: 'Invalid payment code' });
  
  await db.query(
    `INSERT INTO payments (user_id, amount, payment_type, payment_code, proof_image, status) VALUES ($1, $2, $3, $4, $5, 'pending')`,
    [req.user.id, amount, 'registration', payment_code, proof]
  );
  res.json({ message: 'Payment submitted. Awaiting approval.' });
});

router.post('/withdraw', authenticate, async (req, res) => {
  const { amount, phone } = req.body;
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Invalid amount' });
  
  const { rows } = await db.query(`SELECT balance FROM users WHERE id = $1`, [req.user.id]);
  const user = rows[0];
  if (!user || user.balance < amount) return res.status(400).json({ error: 'Insufficient balance' });
  
  await db.query(`UPDATE users SET balance = balance - $1 WHERE id = $2`, [amount, req.user.id]);
  await db.query(`INSERT INTO withdrawals (user_id, amount, phone, status) VALUES ($1, $2, $3, 'pending')`,
    [req.user.id, amount, phone || '']);
  res.json({ message: 'Withdrawal request submitted!' });
});

router.get('/packages', async (req, res) => {
  const { rows } = await db.query(`SELECT * FROM packages`);
  res.json(rows);
});

router.post('/buy-package', authenticate, upload.single('proof'), async (req, res) => {
  const { package_id, payment_code } = req.body;
  const proof = req.file ? '/uploads/' + req.file.filename : null;
  
  const { rows: packages } = await db.query(`SELECT * FROM packages WHERE id = $1`, [package_id]);
  const pkg = packages[0];
  if (!pkg) return res.status(400).json({ error: 'Package not found' });
  
  if (payment_code !== '1261484') {
    return res.status(400).json({ error: 'Invalid payment code' });
  }
  
  await db.query(
    `INSERT INTO payments (user_id, amount, payment_type, payment_code, proof_image, status) VALUES ($1, $2, 'package', $3, $4, 'pending')`,
    [req.user.id, pkg.price, payment_code, proof]
  );
  
  await db.query(`INSERT INTO user_packages (user_id, package_id) VALUES ($1, $2)`,
    [req.user.id, package_id]);
  
  res.json({ message: 'Package purchased successfully! Profit of ' + pkg.profit_amount + ' RWF will be credited in ' + pkg.duration_days + ' days.' });
});

router.get('/my-packages', authenticate, async (req, res) => {
  const { rows } = await db.query(
    `SELECT up.*, p.name, p.price, p.profit_amount, p.duration_days 
     FROM user_packages up 
     JOIN packages p ON up.package_id = p.id 
     WHERE up.user_id = $1`, 
    [req.user.id]
  );
  res.json(rows);
});

router.get('/my-payments', authenticate, async (req, res) => {
  const { rows } = await db.query(`SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at DESC`, [req.user.id]);
  res.json(rows);
});

router.get('/my-withdrawals', authenticate, async (req, res) => {
  const { rows } = await db.query(`SELECT * FROM withdrawals WHERE user_id = $1 ORDER BY created_at DESC`, [req.user.id]);
  res.json(rows);
});

router.get('/balance', authenticate, async (req, res) => {
  const { rows } = await db.query(`SELECT balance, bonus_received, account_opened FROM users WHERE id = $1`, [req.user.id]);
  res.json(rows[0]);
});

router.post('/deposit', authenticate, upload.single('proof'), async (req, res) => {
  const { amount, payment_code } = req.body;
  const proof = req.file ? '/uploads/' + req.file.filename : null;
  
  if (!amount || parseInt(amount) <= 0) return res.status(400).json({ error: 'Invalid amount' });
  if (payment_code !== '1261484') return res.status(400).json({ error: 'Invalid payment code' });
  
  await db.query(
    `INSERT INTO payments (user_id, amount, payment_type, payment_code, proof_image, status) VALUES ($1, $2, 'deposit', $3, $4, 'approved')`,
    [req.user.id, amount, payment_code, proof]
  );
  await db.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [amount, req.user.id]);
  res.json({ message: 'Deposit successful! ' + amount + ' RWF added to your balance.' });
});

router.post('/buy-package-balance', authenticate, async (req, res) => {
  const { package_id } = req.body;
  
  const { rows: packages } = await db.query(`SELECT * FROM packages WHERE id = $1`, [package_id]);
  const pkg = packages[0];
  if (!pkg) return res.status(400).json({ error: 'Package not found' });
  
  const { rows: users } = await db.query(`SELECT balance, bonus_received FROM users WHERE id = $1`, [req.user.id]);
  const user = users[0];
  if (user.balance < pkg.price) return res.status(400).json({ error: 'Insufficient balance' });
  
  await db.query(`UPDATE users SET balance = balance - $1 WHERE id = $2`, [pkg.price, req.user.id]);
  await db.query(`INSERT INTO user_packages (user_id, package_id) VALUES ($1, $2)`,
    [req.user.id, package_id]);
  await db.query(`INSERT INTO payments (user_id, amount, payment_type, status) VALUES ($1, $2, 'package', 'approved')`,
    [req.user.id, pkg.price]);
  
  if (user.bonus_received === 0) {
    await db.query(`UPDATE users SET bonus_received = 1, balance = balance + 2000 WHERE id = $1`, [req.user.id]);
    res.json({ message: 'Package purchased! +2000 RWF BONUS Added! Profit of ' + pkg.profit_amount + ' RWF will be credited in ' + pkg.duration_days + ' days.' });
  } else {
    res.json({ message: 'Package purchased successfully! Profit of ' + pkg.profit_amount + ' RWF will be credited in ' + pkg.duration_days + ' days.' });
  }
});

router.get('/admin/users', authenticate, async (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  const { rows } = await db.query(`SELECT id, name, phone, email, balance, bonus_received, created_at FROM users`);
  res.json(rows);
});

router.get('/admin/user-packages', authenticate, async (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  const { rows } = await db.query(
    `SELECT u.name, u.phone, p.name as package_name, p.price, p.profit_amount, up.purchase_date, up.status 
     FROM user_packages up 
     JOIN users u ON up.user_id = u.id 
     JOIN packages p ON up.package_id = p.id`
  );
  res.json(rows);
});

router.get('/admin/payments', authenticate, async (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  const { rows } = await db.query(
    `SELECT u.name, u.phone, pay.amount, pay.payment_type, pay.payment_code, pay.status, pay.created_at 
     FROM payments pay 
     JOIN users u ON pay.user_id = u.id`
  );
  res.json(rows);
});

router.post('/admin/approve-payment', authenticate, async (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  const { payment_id, user_id } = req.body;
  
  const { rows: payments } = await db.query(`SELECT amount, payment_type FROM payments WHERE id = $1`, [payment_id]);
  const payment = payments[0];
  if (!payment) return res.status(500).json({ error: 'Payment not found' });
  
  await db.query(`UPDATE payments SET status = 'approved' WHERE id = $1`, [payment_id]);
  
  if (payment.payment_type === 'registration') {
    await db.query(`UPDATE users SET bonus_received = 1, account_opened = 1, balance = balance + 2000 WHERE id = $1`, [user_id]);
  } else if (payment.payment_type === 'deposit') {
    await db.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [payment.amount, user_id]);
  } else if (payment.payment_type === 'package') {
    await db.query(`UPDATE users SET bonus_received = 1, balance = balance + 2000 WHERE id = $1`, [user_id]);
  }
  
  res.json({ message: 'Payment approved' });
});

router.get('/admin/withdrawals', authenticate, async (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  const { rows } = await db.query(`SELECT w.*, u.name, u.phone as user_phone FROM withdrawals w JOIN users u ON w.user_id = u.id`);
  res.json(rows);
});

router.post('/admin/approve-withdrawal', authenticate, async (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  const { withdrawal_id } = req.body;
  await db.query(`UPDATE withdrawals SET status = 'approved' WHERE id = $1`, [withdrawal_id]);
  res.json({ message: 'Withdrawal approved' });
});

router.post('/admin/give-bonus', authenticate, async (req, res) => {
  if (!req.user.is_admin) return res.status(403).json({ error: 'Admin only' });
  const { user_id, amount } = req.body;
  if (!user_id || !amount || amount <= 0) return res.status(400).json({ error: 'Invalid amount' });
  await db.query(`UPDATE users SET balance = balance + $1 WHERE id = $2`, [amount, user_id]);
  await db.query(`INSERT INTO payments (user_id, amount, payment_type, payment_code, status) VALUES ($1, $2, 'bonus', 'ADMIN', 'approved')`,
    [user_id, amount]);
  res.json({ message: 'Bonus of ' + amount + ' RWF given to user!' });
});

module.exports = router;