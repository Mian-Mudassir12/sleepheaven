# Sleep Heaven backend setup

The website uses Neon Postgres through Vercel serverless functions.

Set these values in Vercel project settings. Do not put secret values in chat or in GitHub files.

DATABASE_URL is the Neon connection string for the Sleep Heaven database.
ADMIN_TOKEN is a private admin token chosen by the owner in Vercel.
ORDER_EMAIL is optional. It receives order email copies.
RESEND_API_KEY is optional. It sends order email copies through Resend.
ORDER_FROM_EMAIL is optional. It sets the sender for order email copies.

After the values are saved in Vercel, redeploy the ui merge preview. Open admin.html, enter the admin token, then use Save catalogue to Neon once. Product changes, orders and leads then use Neon.
