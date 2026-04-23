const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const publicPath = path.join(__dirname, 'public');
app.use(express.static(publicPath));

try {
  require('./models/db');
  console.log('Database loaded');
} catch (e) {
  console.log('Database error:', e.message);
}

const userRoutes = require('./routes/users');
app.use('/api', userRoutes);

app.get('/', (req, res) => {
  res.sendFile(path.join(publicPath, 'index.html'));
});

app.get('/register', (req, res) => {
  res.sendFile(path.join(publicPath, 'register.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(publicPath, 'login.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(publicPath, 'dashboard.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(publicPath, 'admin.html'));
});

process.on('uncaughtException', (err) => {
  console.log('Error:', err.message);
});

process.on('unhandledRejection', (err) => {
  console.log('Error:', err.message);
});

module.exports = app;