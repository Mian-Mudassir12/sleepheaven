const { db } = require('./_db');
const { processDueReminders } = require('./_reminders');

function authorized(req) {
  const cronSecret = process.env.CRON_SECRET;
  const adminToken = process.env.ADMIN_TOKEN;
  if (cronSecret && req.headers.authorization === 'Bearer ' + cronSecret) return true;
  if (adminToken && req.headers['x-admin-token'] === adminToken) return true;
  return false;
}

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (!authorized(req)) {
    res.status(401).json({ error: 'Reminder access is required' });
    return;
  }
  const sql = await db(res);
  if (!sql) return;
  try {
    const result = await processDueReminders(sql);
    res.status(200).json({ ok: true, ...result });
  } catch (error) {
    res.status(500).json({ error: 'Reminder request failed' });
  }
};
