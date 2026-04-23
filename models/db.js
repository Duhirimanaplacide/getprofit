const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const initDb = async () => {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        balance REAL DEFAULT 0,
        bonus_received INTEGER DEFAULT 0,
        account_opened INTEGER DEFAULT 0,
        is_admin INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS packages (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        price REAL NOT NULL,
        profit_amount REAL NOT NULL,
        duration_days INTEGER DEFAULT 3
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS user_packages (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        package_id INTEGER NOT NULL,
        purchase_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        status TEXT DEFAULT 'active',
        profit_paid INTEGER DEFAULT 0,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (package_id) REFERENCES packages(id)
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        payment_type TEXT NOT NULL,
        payment_code TEXT NOT NULL,
        proof_image TEXT,
        status TEXT DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS withdrawals (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        phone TEXT,
        status TEXT DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);

    const { rows } = await client.query('SELECT * FROM packages');
    if (rows.length === 0) {
      const packageData = [
        ['Vehicle A', 5000, 7000, 3],
        ['Vehicle B', 10000, 15000, 3],
        ['Vehicle C', 20000, 32000, 3],
        ['Vehicle D', 30000, 48000, 3],
        ['Vehicle E', 35000, 56000, 3],
        ['Vehicle F', 50000, 80000, 3]
      ];
      for (const p of packageData) {
        await client.query(
          'INSERT INTO packages (name, price, profit_amount, duration_days) VALUES ($1, $2, $3, $4)',
          p
        );
      }
      console.log('Packages seeded');
    }

    const { rows: adminRows } = await client.query('SELECT * FROM users WHERE is_admin = 1');
    if (adminRows.length === 0) {
      const bcrypt = require('bcryptjs');
      const adminPassword = bcrypt.hashSync('duhire12', 10);
      await client.query(
        'INSERT INTO users (name, phone, email, password, is_admin) VALUES ($1, $2, $3, $4, 1)',
        ['Placide', '0794099879', 'admin@getprofit.rw', adminPassword]
      );
      console.log('Admin user created - Phone: 0794099879, Password: duhire12');
    }

    console.log('Database initialized');
  } finally {
    client.release();
  }
};

initDb().catch(console.error);

module.exports = pool;