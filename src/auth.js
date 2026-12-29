const bcrypt = require('bcryptjs');
const db = require('./db');
const { MODULES } = require('./config');

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: 'Please sign in to continue.' });
  const user = db.prepare('SELECT id,name,email,role FROM users WHERE id=?').get(req.session.userId);
  if (!user) { req.session.destroy(() => {}); return res.status(401).json({ error: 'Session expired. Please sign in again.' }); }
  req.user = user;
  next();
}
function requireOwner(req, res, next) {
  if (!['owner','admin'].includes(req.user.role)) return res.status(403).json({ error: 'Only an owner or admin can change plan settings.' });
  next();
}
async function register({ name, email, password }) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!name?.trim() || !normalizedEmail || !String(password || '').trim()) throw Object.assign(new Error('Name, email and password are required.'), { status: 400 });
  if (String(password).length < 8) throw Object.assign(new Error('Password must be at least 8 characters.'), { status: 400 });
  const hash = await bcrypt.hash(password, 10);
  const create = db.transaction(() => {
    const result = db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)').run(name.trim(), normalizedEmail, hash, 'owner');
    const userId = Number(result.lastInsertRowid);
    db.prepare('INSERT INTO subscriptions(user_id,plan_type,billing_status) VALUES(?,?,?)').run(userId, 'free', 'free');
    const activate = db.prepare('INSERT INTO module_entitlements(user_id,module_key,enabled) VALUES(?,?,1)');
    MODULES.slice(0, 5).forEach(module => activate.run(userId, module.key));
    return userId;
  });
  try { return create(); } catch (error) {
    if (String(error.code).includes('SQLITE_CONSTRAINT_UNIQUE')) throw Object.assign(new Error('An account with this email already exists.'), { status: 409 });
    throw error;
  }
}
async function authenticate(email, password) {
  const user = db.prepare('SELECT * FROM users WHERE email=?').get(String(email || '').trim().toLowerCase());
  if (!user || !(await bcrypt.compare(String(password || ''), user.password_hash))) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
module.exports = { requireAuth, requireOwner, register, authenticate };
