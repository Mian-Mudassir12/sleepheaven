/**
 * PLACEHOLDER DATA — edit freely.
 *
 * TESTIMONIALS: Add real customer reviews here.
 * Each object: { quote, name, role, city, avatar }
 * avatar is optional (a URL or data URI).
 *
 * MARQUEE_CLAIMS: Short policy/benefit phrases shown in the
 * infinite marquee strip at the bottom of the hero.
 * Keep them factual — these come from your real store policies.
 */

/* These cards state real store policies only. They are NOT customer reviews.
   When you have real customer reviews (with permission), replace them here:
   { quote, name, role, city, avatar } and change the section heading in index.html. */
const SH_TESTIMONIALS = [
  {
    quote: "Free GTA delivery every evening from 6PM to 10PM. Shipping is available across Canada.",
    name: "Delivery",
    role: "Our promise",
    city: "GTA & Canada-wide",
    avatar: ""
  },
  {
    quote: "Order on WhatsApp in a few taps. No account needed, and we confirm your delivery slot with you.",
    name: "Easy ordering",
    role: "Our promise",
    city: "No account needed",
    avatar: ""
  },
  {
    quote: "Every item is brand new and sealed, with clear CAD pricing and the option to make an offer.",
    name: "Quality & price",
    role: "Our promise",
    city: "Brand new & sealed",
    avatar: ""
  }
];

const SH_MARQUEE_CLAIMS = [
  "Free GTA delivery today 6PM – 10PM",
  "Canada-wide shipping available",
  "All items brand new & sealed",
  "Clear CAD pricing on every product",
  "WhatsApp ordering — no account needed",
  "Make an offer on any product"
];

/* Cart reminders: paste your Make / n8n / Supabase webhook URL to send WhatsApp or email reminders after 10 minutes. */
window.SH_CONFIG = window.SH_CONFIG || { reminderWebhook: "" };
