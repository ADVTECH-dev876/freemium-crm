const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const helmet = require('helmet');
const path = require('node:path');
const db = require('./db');
const { MODULES, FREE_MODULE_LIMIT, FREE_RECORD_LIMIT_PER_MODULE, PAID_PRICE_USD } = require('./config');
const { canEnableModule, canCreateRecord } = require('./entitlements');
const { requireAuth, requireOwner, register, authenticate } = require('./auth');

const app = express();
const PORT = process.env.PORT || 3000;
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '100kb' }));
app.use(session({ secret: process.env.SESSION_SECRET || 'local-prototype-change-this-secret', resave: false, saveUninitialized: false, store: new SQLiteStore({ db: 'sessions.sqlite', dir: path.join(__dirname, '..', 'data') }), cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 24 * 60 * 60 * 1000 } }));
app.use(express.static(path.join(__dirname, '..', 'public')));

function getSubscription(userId) { return db.prepare('SELECT * FROM subscriptions WHERE user_id=?').get(userId); }
function getEnabledModules(userId) { return db.prepare('SELECT module_key FROM module_entitlements WHERE user_id=? AND enabled=1').all(userId).map(x => x.module_key); }
function moduleExists(key) { return MODULES.some(m => m.key === key); }
function moduleIsEnabled(userId, key, planType) { return planType === 'paid' || getEnabledModules(userId).includes(key); }
function entitlementSnapshot(userId) {
  const sub = getSubscription(userId); const enabled = getEnabledModules(userId);
  return { planType: sub.plan_type, billingStatus: sub.billing_status, renewalDate: sub.renewal_date, enabledModules: enabled, moduleLimit: sub.plan_type === 'paid' ? null : FREE_MODULE_LIMIT, recordLimitPerModule: sub.plan_type === 'paid' ? null : FREE_RECORD_LIMIT_PER_MODULE, priceUsdMonthly: PAID_PRICE_USD };
}
function safeRecord(row) { return { id: row.id, moduleKey: row.module_key, ...JSON.parse(row.data), createdAt: row.created_at, updatedAt: row.updated_at }; }

app.post('/api/auth/register', async (req,res,next) => { try { const id = await register(req.body); req.session.userId = id; res.status(201).json({ user: db.prepare('SELECT id,name,email,role FROM users WHERE id=?').get(id) }); } catch(e) { next(e); } });
app.post('/api/auth/login', async (req,res) => { const user = await authenticate(req.body.email, req.body.password); if (!user) return res.status(401).json({ error: 'Email or password is incorrect.' }); req.session.userId = user.id; res.json({ user }); });
app.post('/api/auth/logout', (req,res) => req.session.destroy(() => res.json({ ok: true })));
app.get('/api/auth/me', requireAuth, (req,res) => res.json({ user: req.user, subscription: entitlementSnapshot(req.user.id) }));
app.get('/api/modules', requireAuth, (req,res) => {
  const sub = getSubscription(req.user.id); const enabled = getEnabledModules(req.user.id);
  const modules = MODULES.map(m => ({ ...m, enabled: sub.plan_type === 'paid' || enabled.includes(m.key), selected: enabled.includes(m.key), locked: sub.plan_type !== 'paid' && !enabled.includes(m.key) }));
  res.json({ modules, subscription: entitlementSnapshot(req.user.id) });
});
app.post('/api/modules/:key/enable', requireAuth, requireOwner, (req,res) => {
  const key = req.params.key; if (!moduleExists(key)) return res.status(404).json({ error: 'Unknown module.' });
  const enabled = getEnabledModules(req.user.id); const sub = getSubscription(req.user.id);
  const decision = canEnableModule({ planType: sub.plan_type, enabledModules: enabled, moduleKey: key });
  if (!decision.allowed) return res.status(403).json({ error: decision.message, code: decision.code, upgrade: true });
  db.prepare('INSERT INTO module_entitlements(user_id,module_key,enabled) VALUES(?,?,1) ON CONFLICT(user_id,module_key) DO UPDATE SET enabled=1').run(req.user.id,key);
  res.json({ ok: true, subscription: entitlementSnapshot(req.user.id) });
});
app.post('/api/modules/:key/disable', requireAuth, requireOwner, (req,res) => {
  const key = req.params.key; if (!moduleExists(key)) return res.status(404).json({ error: 'Unknown module.' });
  if (getSubscription(req.user.id).plan_type === 'paid') return res.status(400).json({ error: 'Paid plans include all modules. Module deactivation is not needed.' });
  db.prepare('UPDATE module_entitlements SET enabled=0 WHERE user_id=? AND module_key=?').run(req.user.id,key);
  res.json({ ok: true, subscription: entitlementSnapshot(req.user.id) });
});
app.post('/api/billing/checkout', requireAuth, requireOwner, (req,res) => {
  // STRIPE INTEGRATION POINT: create a Stripe Checkout Session here and return its hosted URL.
  // Do not mark a subscription paid until a verified Stripe webhook confirms payment.
  res.status(501).json({ error: 'Checkout is not connected. Add Stripe Checkout here; the server must activate the plan only after a verified webhook.', integrationPoint: 'src/server.js — POST /api/billing/checkout' });
});
app.get('/api/billing/subscription', requireAuth, (req,res) => res.json(entitlementSnapshot(req.user.id)));

app.get('/api/records/:moduleKey', requireAuth, (req,res) => {
  const key = req.params.moduleKey; if (!moduleExists(key)) return res.status(404).json({ error: 'Unknown module.' });
  const sub = getSubscription(req.user.id); if (!moduleIsEnabled(req.user.id,key,sub.plan_type)) return res.status(403).json({ error: 'This module is locked. Activate it or upgrade to Pro.', code: 'MODULE_LOCKED', upgrade: true });
  const rows = db.prepare('SELECT * FROM records WHERE user_id=? AND module_key=? ORDER BY updated_at DESC,id DESC').all(req.user.id,key);
  res.json({ records: rows.map(safeRecord), count: rows.length, limit: sub.plan_type === 'paid' ? null : FREE_RECORD_LIMIT_PER_MODULE });
});
app.post('/api/records/:moduleKey', requireAuth, (req,res) => {
  const key = req.params.moduleKey; if (!moduleExists(key)) return res.status(404).json({ error: 'Unknown module.' });
  const sub = getSubscription(req.user.id); if (!moduleIsEnabled(req.user.id,key,sub.plan_type)) return res.status(403).json({ error: 'This module is locked. Activate it or upgrade to Pro.', code: 'MODULE_LOCKED', upgrade: true });
  const count = db.prepare('SELECT COUNT(*) AS count FROM records WHERE user_id=? AND module_key=?').get(req.user.id,key).count;
  const decision = canCreateRecord({ planType: sub.plan_type, currentCount: count });
  if (!decision.allowed) return res.status(403).json({ error: decision.message, code: decision.code, upgrade: true });
  const data = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  const result = db.prepare('INSERT INTO records(user_id,module_key,data) VALUES(?,?,?)').run(req.user.id,key,JSON.stringify(data));
  res.status(201).json({ record: safeRecord(db.prepare('SELECT * FROM records WHERE id=?').get(result.lastInsertRowid)) });
});
app.put('/api/records/:moduleKey/:id', requireAuth, (req,res) => {
  const key = req.params.moduleKey; if (!moduleExists(key)) return res.status(404).json({ error: 'Unknown module.' });
  const sub = getSubscription(req.user.id); if (!moduleIsEnabled(req.user.id,key,sub.plan_type)) return res.status(403).json({ error: 'This module is locked.', code: 'MODULE_LOCKED' });
  const existing = db.prepare('SELECT * FROM records WHERE id=? AND user_id=? AND module_key=?').get(Number(req.params.id),req.user.id,key);
  if (!existing) return res.status(404).json({ error: 'Record not found.' });
  const data = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
  db.prepare('UPDATE records SET data=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(JSON.stringify(data),existing.id);
  res.json({ record: safeRecord(db.prepare('SELECT * FROM records WHERE id=?').get(existing.id)) });
});
app.delete('/api/records/:moduleKey/:id', requireAuth, (req,res) => {
  const key = req.params.moduleKey; if (!moduleExists(key)) return res.status(404).json({ error: 'Unknown module.' });
  const sub = getSubscription(req.user.id); if (!moduleIsEnabled(req.user.id,key,sub.plan_type)) return res.status(403).json({ error: 'This module is locked.', code: 'MODULE_LOCKED' });
  const result = db.prepare('DELETE FROM records WHERE id=? AND user_id=? AND module_key=?').run(Number(req.params.id),req.user.id,key);
  if (!result.changes) return res.status(404).json({ error: 'Record not found.' });
  res.json({ ok: true });
});

// Minimal user administration: owners/admins can invite by creating a member with a temporary password.
app.post('/api/team', requireAuth, requireOwner, async (req,res,next) => {
  try {
    const { name,email,password,role='member' } = req.body;
    if (!['admin','member'].includes(role)) return res.status(400).json({ error: 'Role must be admin or member.' });
    const bcrypt = require('bcryptjs');
    if (!name?.trim() || !email?.trim() || !password || password.length < 8) return res.status(400).json({ error: 'Name, email and a password of at least 8 characters are required.' });
    const hash = await bcrypt.hash(password,10);
    const info = db.prepare('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)').run(name.trim(),email.trim().toLowerCase(),hash,role);
    const userId = Number(info.lastInsertRowid);
    db.prepare('INSERT INTO subscriptions(user_id,plan_type,billing_status) VALUES(?,?,?)').run(userId,'free','free');
    res.status(201).json({ user: { id:userId,name:name.trim(),email:email.trim().toLowerCase(),role } });
  } catch(e) { if (String(e.code).includes('SQLITE_CONSTRAINT_UNIQUE')) return res.status(409).json({ error:'Email already exists.' }); next(e); }
});
app.get('/api/team', requireAuth, requireOwner, (req,res) => res.json({ users: db.prepare('SELECT id,name,email,role,created_at AS createdAt FROM users ORDER BY id').all() }));

app.use('/api', (err,req,res,next) => { console.error(err); res.status(err.status || 500).json({ error: err.status ? err.message : 'Unexpected server error.' }); });
app.get('*', (req,res) => res.sendFile(path.join(__dirname,'..','public','index.html')));
if (require.main === module) app.listen(PORT, () => console.log(`CRM running at http://localhost:${PORT}`));
module.exports = app;
