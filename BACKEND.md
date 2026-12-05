# Sleep Heaven backend setup

The website uses Neon Postgres through Vercel serverless functions.

Set these values in Vercel project settings. Do not put secret values in chat or in GitHub files.

DATABASE_URL is the Neon connection string for the Sleep Heaven database.
ADMIN_TOKEN is the one time setup code chosen by the owner in Vercel. Daily admin login uses email and password.
ORDER_EMAIL is optional. It receives order email copies.
RESEND_API_KEY is optional. It sends order email copies through Resend.
ORDER_FROM_EMAIL is optional. It sets the sender for order email copies.
CRON_SECRET is needed for the reminder schedule. Choose a private value in Vercel.
WHATSAPP_ACCESS_TOKEN is optional. It sends automatic WhatsApp discount messages.
WHATSAPP_PHONE_NUMBER_ID is optional. It is the WhatsApp sender number id.
WHATSAPP_TEMPLATE_NAME is optional. It is the approved WhatsApp template name.
WHATSAPP_TEMPLATE_LANGUAGE is optional. Use the template language code.

The WhatsApp template body must read: Hello {{1}}. We noticed you left items in your cart. Is something stopping your order? Sleep Heaven has a 10 CAD discount for you. Complete your order here: {{2}}.

Cart reminders become due after 20 minutes. The reminder schedule checks due cart reminders and sends email or WhatsApp when the matching sender values are saved.

After the values are saved in Vercel, redeploy the ui merge preview. Open the person icon on the website. Create the admin account one time with email, password and setup code. Then use Save catalogue to Neon once. Forgot password email needs RESEND_API_KEY and ORDER_FROM_EMAIL. Product changes, orders and leads then use Neon.
