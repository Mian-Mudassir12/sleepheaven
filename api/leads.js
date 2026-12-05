const { db, requireAdmin } = require('./_db');

async function sendDiscountEmail(email, name) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ORDER_FROM_EMAIL || 'Sleep Heaven <onboarding@resend.dev>';
  if (!apiKey || !email) return;
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: email,
      subject: 'Your Sleep Heaven 10 CAD discount',
      text: 'Hello ' + (name || '') + '. Sleep Heaven has a 10 CAD discount for you. Complete your order and mention this discount.'
    })
  });
}

module.exports = async (req, res) => {
  const sql = await db(res);
  if (!sql) return;
  try {
    if (req.method === 'GET') {
      if (!requireAdmin(req, res)) return;
      const leads = await sql`SELECT * FROM leads ORDER BY created_at DESC LIMIT 200`;
      const carts = await sql`SELECT * FROM cart_events ORDER BY created_at DESC LIMIT 200`;
      res.status(200).json({
        leads: leads.map(row => ({ id: row.id, name: row.name, phone: row.phone, email: row.email, consent: !!row.consent, createdAt: row.created_at })),
        carts: carts.map(row => ({ id: row.id, name: row.lead_name, phone: row.phone, email: row.email, consent: !!row.consent, items: row.items || [], subtotal: Number(row.subtotal), discountAmount: Number(row.discount_amount || 10), reason: row.reason || 'cart', reminderDueAt: row.reminder_due_at, clearDueAt: row.clear_due_at, createdAt: row.created_at }))
      });
      return;
    }
    if (req.method === 'POST') {
      const body = req.body || {};
      const lead = body.lead || body;
      const name = String(lead.name || '').trim();
      const phone = String(lead.phone || '').trim();
      const email = String(lead.email || '').trim();
      const consent = !!lead.consent;
      if (name || phone || email) {
        await sql`INSERT INTO leads (name, phone, email, consent) VALUES (${name}, ${phone}, ${email}, ${consent})`;
      }
      if (body.cart && Array.isArray(body.cart.items) && body.cart.items.length) {
        const reason = String(body.reason || 'cart');
        await sql`
          INSERT INTO cart_events (lead_name, phone, email, consent, items, subtotal, discount_amount, reason)
          VALUES (${name}, ${phone}, ${email}, ${consent}, ${JSON.stringify(body.cart.items)}::jsonb, ${Number(body.cart.subtotal || 0)}, 10, ${reason})`;
        if (consent && email && body.sendReminder) {
          try { await sendDiscountEmail(email, name); } catch (error) {}
        }
      }
      res.status(200).json({ ok: true });
      return;
    }
    res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    res.status(500).json({ error: 'Lead request failed' });
  }
};
