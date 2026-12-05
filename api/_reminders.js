const SITE_URL = 'https://sleepheaven.vercel.app';

function cleanPhone(phone) {
  let digits = String(phone || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 10) digits = '1' + digits;
  return digits;
}

async function sendDiscountEmail(row) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.ORDER_FROM_EMAIL || 'Sleep Heaven <onboarding@resend.dev>';
  if (!row.email) return 'no_email';
  if (!apiKey) return 'not_configured';
  const name = row.lead_name || 'Customer';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: row.email,
      subject: 'Your Sleep Heaven 10 CAD discount',
      text: 'Hello ' + name + '. We noticed you left items in your cart. Is something stopping your order? Complete your order now and get 10 CAD off. Open Sleep Heaven here: ' + SITE_URL + '. Mention this discount in your order notes.'
    })
  });
  return response.ok ? 'sent' : 'failed';
}

async function sendDiscountWhatsApp(row) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME;
  const language = process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en_US';
  const version = process.env.WHATSAPP_GRAPH_VERSION || 'v21.0';
  const to = cleanPhone(row.phone);
  if (!to) return 'no_phone';
  if (!accessToken || !phoneNumberId || !templateName) return 'not_configured';
  const response = await fetch('https://graph.facebook.com/' + version + '/' + phoneNumberId + '/messages', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: templateName,
        language: { code: language },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: row.lead_name || 'Customer' },
              { type: 'text', text: SITE_URL }
            ]
          }
        ]
      }
    })
  });
  return response.ok ? 'sent' : 'failed';
}

async function hasOrderAfter(sql, row) {
  const orders = await sql`
    SELECT id FROM orders
    WHERE created_at > ${row.created_at}
      AND ((${row.phone || ''} <> '' AND customer->>'phone' = ${row.phone || ''}) OR (${row.email || ''} <> '' AND lower(customer->>'email') = lower(${row.email || ''})))
    LIMIT 1`;
  return orders.length > 0;
}

async function processDueReminders(sql) {
  const rows = await sql`
    SELECT * FROM cart_events
    WHERE consent = TRUE
      AND reminder_sent_at IS NULL
      AND external_due_at <= NOW()
      AND reminder_status IN ('pending', 'waiting_setup', 'failed')
    ORDER BY external_due_at ASC
    LIMIT 25`;
  let sent = 0;
  let skipped = 0;
  let waiting = 0;
  for (const row of rows) {
    if (await hasOrderAfter(sql, row)) {
      await sql`UPDATE cart_events SET reminder_status = 'skipped_order', reminder_sent_at = NOW() WHERE id = ${row.id}`;
      skipped += 1;
      continue;
    }
    let emailStatus = 'pending';
    let whatsappStatus = 'pending';
    let errorText = '';
    try { emailStatus = await sendDiscountEmail(row); } catch (error) { emailStatus = 'failed'; errorText = 'email failed'; }
    try { whatsappStatus = await sendDiscountWhatsApp(row); } catch (error) { whatsappStatus = 'failed'; errorText = errorText || 'whatsapp failed'; }
    if (emailStatus === 'sent' || whatsappStatus === 'sent') {
      await sql`UPDATE cart_events SET reminder_status = 'sent', email_status = ${emailStatus}, whatsapp_status = ${whatsappStatus}, reminder_error = ${errorText}, reminder_sent_at = NOW() WHERE id = ${row.id}`;
      sent += 1;
    } else if (emailStatus === 'not_configured' || whatsappStatus === 'not_configured') {
      await sql`UPDATE cart_events SET reminder_status = 'waiting_setup', email_status = ${emailStatus}, whatsapp_status = ${whatsappStatus}, reminder_error = ${errorText} WHERE id = ${row.id}`;
      waiting += 1;
    } else {
      await sql`UPDATE cart_events SET reminder_status = 'failed', email_status = ${emailStatus}, whatsapp_status = ${whatsappStatus}, reminder_error = ${errorText} WHERE id = ${row.id}`;
    }
  }
  return { checked: rows.length, sent, skipped, waiting };
}

module.exports = { processDueReminders };
