const { neon } = require('@neondatabase/serverless');

let schemaReady = false;

function getSql() {
  if (!process.env.DATABASE_URL) return null;
  return neon(process.env.DATABASE_URL);
}

async function ensureSchema(sql) {
  if (schemaReady) return;
  await sql`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      image TEXT NOT NULL DEFAULT '',
      details JSONB NOT NULL DEFAULT '[]'::jsonb,
      variants JSONB NOT NULL DEFAULT '[]'::jsonb,
      colours JSONB NOT NULL DEFAULT '[]'::jsonb,
      featured BOOLEAN NOT NULL DEFAULT FALSE,
      price_on_request BOOLEAN NOT NULL DEFAULT FALSE,
      source TEXT NOT NULL DEFAULT 'Sleep Heaven admin',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      items JSONB NOT NULL DEFAULT '[]'::jsonb,
      subtotal NUMERIC NOT NULL DEFAULT 0,
      discount NUMERIC NOT NULL DEFAULT 0,
      total NUMERIC NOT NULL DEFAULT 0,
      customer JSONB NOT NULL DEFAULT '{}'::jsonb,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS leads (
      id BIGSERIAL PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      consent BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS cart_events (
      id BIGSERIAL PRIMARY KEY,
      lead_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      consent BOOLEAN NOT NULL DEFAULT FALSE,
      items JSONB NOT NULL DEFAULT '[]'::jsonb,
      subtotal NUMERIC NOT NULL DEFAULT 0,
      discount_percent INTEGER NOT NULL DEFAULT 0,
      discount_amount NUMERIC NOT NULL DEFAULT 10,
      reason TEXT NOT NULL DEFAULT 'cart',
      reminder_due_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '10 minutes',
      clear_due_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '20 minutes',
      external_due_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '20 minutes',
      reminder_status TEXT NOT NULL DEFAULT 'pending',
      email_status TEXT NOT NULL DEFAULT 'pending',
      whatsapp_status TEXT NOT NULL DEFAULT 'pending',
      reminder_error TEXT NOT NULL DEFAULT '',
      reminder_sent_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
  await sql`ALTER TABLE cart_events ADD COLUMN IF NOT EXISTS discount_amount NUMERIC NOT NULL DEFAULT 10`;
  await sql`ALTER TABLE cart_events ADD COLUMN IF NOT EXISTS reason TEXT NOT NULL DEFAULT 'cart'`;
  await sql`ALTER TABLE cart_events ADD COLUMN IF NOT EXISTS external_due_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '20 minutes'`;
  await sql`ALTER TABLE cart_events ADD COLUMN IF NOT EXISTS reminder_status TEXT NOT NULL DEFAULT 'pending'`;
  await sql`ALTER TABLE cart_events ADD COLUMN IF NOT EXISTS email_status TEXT NOT NULL DEFAULT 'pending'`;
  await sql`ALTER TABLE cart_events ADD COLUMN IF NOT EXISTS whatsapp_status TEXT NOT NULL DEFAULT 'pending'`;
  await sql`ALTER TABLE cart_events ADD COLUMN IF NOT EXISTS reminder_error TEXT NOT NULL DEFAULT ''`;
  schemaReady = true;
}

async function db(res) {
  const sql = getSql();
  if (!sql) {
    res.status(503).json({ error: 'Database is not configured' });
    return null;
  }
  await ensureSchema(sql);
  return sql;
}

function requireAdmin(req, res) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) {
    res.status(503).json({ error: 'Admin token is not configured' });
    return false;
  }
  if (req.headers['x-admin-token'] !== token) {
    res.status(401).json({ error: 'Admin token is required' });
    return false;
  }
  return true;
}

function productFromRow(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    image: row.image,
    details: row.details || [],
    variants: row.variants || [],
    colours: row.colours || [],
    featured: !!row.featured,
    priceOnRequest: !!row.price_on_request,
    source: row.source || 'Sleep Heaven admin'
  };
}

module.exports = { db, requireAdmin, productFromRow };
