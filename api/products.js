const { db, requireAdmin, productFromRow } = require('./_db');

async function upsertProduct(sql, product) {
  const id = String(product.id || ('admin-' + Date.now())).trim();
  const name = String(product.name || '').trim();
  const category = String(product.category || '').trim();
  if (!id || !name || !category) throw new Error('Product id, name and category are required');
  await sql`
    INSERT INTO products (id, name, category, image, details, variants, colours, featured, price_on_request, source, updated_at)
    VALUES (${id}, ${name}, ${category}, ${String(product.image || '')}, ${JSON.stringify(product.details || [])}::jsonb, ${JSON.stringify(product.variants || [])}::jsonb, ${JSON.stringify(product.colours || [])}::jsonb, ${!!product.featured}, ${!!product.priceOnRequest}, ${String(product.source || 'Sleep Heaven admin')}, NOW())
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      category = EXCLUDED.category,
      image = EXCLUDED.image,
      details = EXCLUDED.details,
      variants = EXCLUDED.variants,
      colours = EXCLUDED.colours,
      featured = EXCLUDED.featured,
      price_on_request = EXCLUDED.price_on_request,
      source = EXCLUDED.source,
      updated_at = NOW()`;
  return id;
}

module.exports = async (req, res) => {
  const sql = await db(res);
  if (!sql) return;
  try {
    if (req.method === 'GET') {
      const rows = await sql`SELECT * FROM products ORDER BY featured DESC, category ASC, name ASC`;
      res.status(200).json({ products: rows.map(productFromRow) });
      return;
    }
    if (!await requireAdmin(sql, req, res)) return;
    if (req.method === 'POST') {
      const body = req.body || {};
      const products = Array.isArray(body.products) ? body.products : [body.product || body];
      const ids = [];
      for (const product of products) ids.push(await upsertProduct(sql, product));
      res.status(200).json({ ok: true, ids });
      return;
    }
    if (req.method === 'DELETE') {
      const id = String((req.query && req.query.id) || (req.body && req.body.id) || '').trim();
      if (!id) { res.status(400).json({ error: 'Product id is required' }); return; }
      await sql`DELETE FROM products WHERE id = ${id}`;
      res.status(200).json({ ok: true });
      return;
    }
    res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    res.status(500).json({ error: 'Product request failed' });
  }
};
