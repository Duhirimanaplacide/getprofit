const db = require('./models/db');
db.run("DELETE FROM users WHERE phone = '0794099879'", (e) => {
  if (e) console.log(e);
  else {
    db.run("UPDATE users SET phone = '0794099879', password = '$2b$10$NzS8TSnmm1KWqbuHATCEROqhvxwqbIefJJMfU.XjKboQ1.WMyR.7C', name = 'Placide' WHERE is_admin = 1", (e2) => {
      if (e2) console.log(e2);
      else console.log("Admin updated to 0794099879");
    });
  }
});