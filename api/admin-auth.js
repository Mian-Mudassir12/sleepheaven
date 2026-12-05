const crypto = require('crypto');
const { db, getAdminSession, hashToken } = require('./_db');

function cleanEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return salt + ':' + hash;
}

function verifyPassword(password, stored) {
  const parts = String(stored || '').split(':');
  if (parts.length !== 2) return false;
  const expected = Buffer.from(parts[1], 'hex');
  const actual = crypto.scryptSync(String(password), parts[0], 64);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

async function createSession(sql, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await sql`INSERT INTO admin_sessions (user_id, token_hash, expires_at) VALUES (${userId}, ${hashToken(token)}, NOW() + INTERVAL '7 days')`;
  return token;
}

async function sendResetEmail(email, code) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ORDER_FROM_EMAIL || 'Sleep Heaven <onboarding@resend.dev>';
  if (!apiKey) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: email,
      subject: 'Sleep Heaven admin reset code',
      text: 'Your Sleep Heaven admin reset code is ' + code + '. This code works for 30 minutes.'
    })
  });
  return response.ok;
}

module.exports = async (req, res) => {
  const sql = await db(res);
  if (!sql) return;
  try {
    if (req.method === 'GET') {
      const users = await sql`SELECT id FROM admin_users LIMIT 1`;
      const session = await getAdminSession(sql, req);
      res.status(200).json({ setupNeeded: users.length === 0, authenticated: !!session, email: session ? session.email : '' });
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Method not allowed' });
      return;
    }
    const body = req.body || {};
    const action = String(body.action || '');
    const email = cleanEmail(body.email);
    const password = String(body.password || '');
    if (action === 'setup') {
      const users = await sql`SELECT id FROM admin_users LIMIT 1`;
      if (users.length) { res.status(409).json({ error: 'Admin is already created' }); return; }
      if (!process.env.ADMIN_TOKEN || String(body.setupCode || '') !== process.env.ADMIN_TOKEN) { res.status(401).json({ error: 'Setup code is not correct' }); return; }
      if (!email || password.length < 8) { res.status(400).json({ error: 'Email and a password with 8 characters are required' }); return; }
      const rows = await sql`INSERT INTO admin_users (email, password_hash) VALUES (${email}, ${hashPassword(password)}) RETURNING id, email`;
      const token = await createSession(sql, rows[0].id);
      res.status(200).json({ ok: true, token, email: rows[0].email });
      return;
    }
    if (action === 'login') {
      const rows = await sql`SELECT id, email, password_hash FROM admin_users WHERE email = ${email} LIMIT 1`;
      if (!rows.length || !verifyPassword(password, rows[0].password_hash)) { res.status(401).json({ error: 'Email or password is not correct' }); return; }
      const token = await createSession(sql, rows[0].id);
      res.status(200).json({ ok: true, token, email: rows[0].email });
      return;
    }
    if (action === 'logout') {
      const header = req.headers.authorization || '';
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (token) await sql`DELETE FROM admin_sessions WHERE token_hash = ${hashToken(token)}`;
      res.status(200).json({ ok: true });
      return;
    }
    if (action === 'forgot') {
      const rows = await sql`SELECT id, email FROM admin_users WHERE email = ${email} LIMIT 1`;
      let emailConfigured = !!process.env.RESEND_API_KEY;
      if (rows.length) {
        const code = String(crypto.randomInt(100000, 1000000));
        await sql`INSERT INTO admin_password_resets (user_id, code_hash, expires_at) VALUES (${rows[0].id}, ${hashToken(email + ':' + code)}, NOW() + INTERVAL '30 minutes')`;
        try { emailConfigured = await sendResetEmail(email, code); } catch (error) { emailConfigured = false; }
      }
      res.status(200).json({ ok: true, emailConfigured });
      return;
    }
    if (action === 'reset') {
      const code = String(body.code || '').trim();
      if (!email || !code || password.length < 8) { res.status(400).json({ error: 'Email, reset code and a password with 8 characters are required' }); return; }
      const rows = await sql`
        SELECT admin_password_resets.id, admin_users.id AS user_id
        FROM admin_password_resets
        JOIN admin_users ON admin_users.id = admin_password_resets.user_id
        WHERE admin_users.email = ${email} AND admin_password_resets.code_hash = ${hashToken(email + ':' + code)} AND admin_password_resets.used_at IS NULL AND admin_password_resets.expires_at > NOW()
        ORDER BY admin_password_resets.created_at DESC
        LIMIT 1`;
      if (!rows.length) { res.status(401).json({ error: 'Reset code is not correct' }); return; }
      await sql`UPDATE admin_users SET password_hash = ${hashPassword(password)} WHERE id = ${rows[0].user_id}`;
      await sql`UPDATE admin_password_resets SET used_at = NOW() WHERE id = ${rows[0].id}`;
      await sql`DELETE FROM admin_sessions WHERE user_id = ${rows[0].user_id}`;
      res.status(200).json({ ok: true });
      return;
    }
    res.status(400).json({ error: 'Action is not valid' });
  } catch (error) {
    res.status(500).json({ error: 'Admin login request failed' });
  }
};
