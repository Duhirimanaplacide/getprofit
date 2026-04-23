const db = require('./models/db');
db.run("UPDATE users SET phone = '0794023480' WHERE is_admin = 1", (err) => {
  if (err) console.error(err);
  else console.log("Admin phone updated to 0794023480");
});