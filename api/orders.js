const { db, requireAdmin } = require('./_db');

async function sendOrderEmail(order) {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.ORDER_EMAIL;
  const from = process.env.ORDER_FROM_EMAIL || 'Sleep Heaven <onboarding@resend.dev>';
  if (!apiKey || !to) return;
  const customer = order.customer || {};
  const lines = (order.items || []).map(item => item.name + ' · ' + item.variant + ' · Qty ' + item.quantity).join('\n');
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to,
      subject: 'New Sleep Heaven order ' + order.id,
      text: 'Order ' + order.id + '\nTotal: $' + order.total + ' CAD\n\n' + lines + '\n\nCustomer: ' + (customer.firstName || '') + ' ' + (customer.lastName || '') + '\nPhone: ' + (customer.phone || '') + '\nEmail: ' + (customer.email || '') + '\nCity: ' + (customer.city || '')
    })
  });
}

module.exports = async (req, res) => {
  const sql = await db(res);
  if (!sql) return;
  try {
    if (req.method === 'GET') {
      if (!await requireAdmin(sql, req, res)) return;
      const rows = await sql`SELECT * FROM orders ORDER BY created_at DESC LIMIT 200`;
      res.status(200).json({ orders: rows.map(row => ({ id: row.id, createdAt: row.created_at, items: row.items || [], subtotal: Number(row.subtotal), discount: Number(row.discount), total: Number(row.total), customer: row.customer || {}, status: row.status })) });
      return;
    }
    if (req.method === 'PATCH') {
      if (!await requireAdmin(sql, req, res)) return;
      const body = req.body || {};
      const id = String(body.id || '').trim();
      const status = String(body.status || '').trim();
      const allowed = ['new', 'confirmed', 'delivered', 'cancelled'];
      if (!id || !allowed.includes(status)) {
        res.status(400).json({ error: 'Order status is not valid' });
        return;
      }
      await sql`UPDATE orders SET status = ${status} WHERE id = ${id}`;
      res.status(200).json({ ok: true, id, status });
      return;
    }
    if (req.method === 'POST') {
      const body = req.body || {};
      const order = {
        id: String(body.id || ('SH' + Date.now())),
        items: Array.isArray(body.items) ? body.items : [],
        subtotal: Number(body.subtotal || 0),
        discount: Number(body.discount || 0),
        total: Number(body.total || 0),
        customer: body.customer || {}
      };
      await sql`
        INSERT INTO orders (id, items, subtotal, discount, total, customer)
        VALUES (${order.id}, ${JSON.stringify(order.items)}::jsonb, ${order.subtotal}, ${order.discount}, ${order.total}, ${JSON.stringify(order.customer)}::jsonb)
        ON CONFLICT (id) DO NOTHING`;
      try { await sendOrderEmail(order); } catch (error) {}
      res.status(200).json({ ok: true, id: order.id });
      return;
    }
    res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    res.status(500).json({ error: 'Order request failed' });
  }
};
