const sqlite3 = require('sqlite3').verbose();

const db = new sqlite3.Database('./getprofit.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    balance REAL DEFAULT 0,
    bonus_received INTEGER DEFAULT 0,
    account_opened INTEGER DEFAULT 0,
    is_admin INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS packages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    profit_amount REAL NOT NULL,
    duration_days INTEGER DEFAULT 3
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS user_packages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    package_id INTEGER NOT NULL,
    purchase_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'active',
    profit_paid INTEGER DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (package_id) REFERENCES packages(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    payment_type TEXT NOT NULL,
    payment_code TEXT NOT NULL,
    proof_image TEXT,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS withdrawals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    phone TEXT,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  db.all(`SELECT * FROM packages`, (err, rows) => {
    if (!err && rows.length === 0) {
      const packageData = [
        ['Vehicle A', 5000, 7000, 3],
        ['Vehicle B', 10000, 15000, 3],
        ['Vehicle C', 20000, 32000, 3],
        ['Vehicle D', 30000, 48000, 3],
        ['Vehicle E', 35000, 56000, 3],
        ['Vehicle F', 50000, 80000, 3]
      ];
      const stmt = db.prepare('INSERT INTO packages (name, price, profit_amount, duration_days) VALUES (?, ?, ?, ?)');
      packageData.forEach(p => stmt.run(p));
      stmt.finalize();
      console.log('Packages seeded');
    }
  });

  db.get(`SELECT * FROM users WHERE is_admin = 1`, (err, row) => {
    if (!err && !row) {
      const bcrypt = require('bcryptjs');
      const adminPassword = bcrypt.hashSync('duhire12', 10);
      db.run(`INSERT INTO users (name, phone, email, password, is_admin) VALUES (?, ?, ?, ?, 1)`,
        ['Placide', '0794099879', 'admin@getprofit.rw', adminPassword]);
      console.log('Admin user created - Phone: 0794099879, Password: duhire12');
    }
  });

  console.log('Database initialized');
});

module.exports = db;