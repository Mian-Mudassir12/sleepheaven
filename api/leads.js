const { db, requireAdmin } = require('./_db');
const { processDueReminders } = require('./_reminders');

module.exports = async (req, res) => {
  const sql = await db(res);
  if (!sql) return;
  try {
    if (req.method === 'GET') {
      if (!await requireAdmin(sql, req, res)) return;
      const leads = await sql`SELECT * FROM leads ORDER BY created_at DESC LIMIT 200`;
      const carts = await sql`SELECT * FROM cart_events ORDER BY created_at DESC LIMIT 200`;
      res.status(200).json({
        leads: leads.map(row => ({ id: row.id, name: row.name, phone: row.phone, email: row.email, consent: !!row.consent, createdAt: row.created_at })),
        carts: carts.map(row => ({ id: row.id, name: row.lead_name, phone: row.phone, email: row.email, consent: !!row.consent, items: row.items || [], subtotal: Number(row.subtotal), discountAmount: Number(row.discount_amount || 10), reason: row.reason || 'cart', reminderDueAt: row.reminder_due_at, clearDueAt: row.clear_due_at, externalDueAt: row.external_due_at, reminderStatus: row.reminder_status || 'pending', emailStatus: row.email_status || 'pending', whatsappStatus: row.whatsapp_status || 'pending', reminderSentAt: row.reminder_sent_at, createdAt: row.created_at }))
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
      const cartItems = body.cart && Array.isArray(body.cart.items) ? body.cart.items : [];
      const removedItems = body.removedItem ? [body.removedItem] : [];
      const items = cartItems.length ? cartItems : removedItems;
      if (items.length && consent && (phone || email)) {
        const reason = String(body.reason || 'cart');
        const subtotal = Number(body.cart && body.cart.subtotal ? body.cart.subtotal : items.reduce((sum, item) => sum + (Number(item.price || 0) * Number(item.quantity || 1)), 0));
        const existing = await sql`
          SELECT id FROM cart_events
          WHERE reminder_sent_at IS NULL
            AND reminder_status IN ('pending', 'waiting_setup', 'failed')
            AND created_at > NOW() - INTERVAL '30 minutes'
            AND ((${phone} <> '' AND phone = ${phone}) OR (${email} <> '' AND lower(email) = lower(${email})))
          ORDER BY created_at DESC
          LIMIT 1`;
        if (existing.length) {
          await sql`
            UPDATE cart_events
            SET lead_name = ${name}, phone = ${phone}, email = ${email}, consent = ${consent}, items = ${JSON.stringify(items)}::jsonb, subtotal = ${subtotal}, discount_amount = 10, reason = ${reason}, reminder_due_at = NOW() + INTERVAL '10 minutes', clear_due_at = NOW() + INTERVAL '20 minutes', external_due_at = NOW() + INTERVAL '20 minutes', reminder_status = 'pending'
            WHERE id = ${existing[0].id}`;
        } else {
          await sql`
            INSERT INTO cart_events (lead_name, phone, email, consent, items, subtotal, discount_amount, reason, reminder_due_at, clear_due_at, external_due_at, reminder_status)
            VALUES (${name}, ${phone}, ${email}, ${consent}, ${JSON.stringify(items)}::jsonb, ${subtotal}, 10, ${reason}, NOW() + INTERVAL '10 minutes', NOW() + INTERVAL '20 minutes', NOW() + INTERVAL '20 minutes', 'pending')`;
        }
      }
      try { await processDueReminders(sql); } catch (error) {}
      res.status(200).json({ ok: true });
      return;
    }
    res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    res.status(500).json({ error: 'Lead request failed' });
  }
};
