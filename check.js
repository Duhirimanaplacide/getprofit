const db = require('./models/db');
db.all("SELECT id, phone, is_admin FROM users", (err, rows) => {
  console.log(JSON.stringify(rows, null, 2));
});