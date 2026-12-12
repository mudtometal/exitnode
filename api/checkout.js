// POST /api/checkout starts a Stripe payment for the book plus shipping. The amount is worked out here, never taken from the page.
// GET  /api/checkout tells the page whether payments are switched on.
// Needs two settings in Vercel (Project → Settings → Environment Variables):
//   STRIPE_SECRET_KEY       sk_live_… or sk_test_…
//   STRIPE_PUBLISHABLE_KEY  pk_live_… or pk_test_…

const ITEM = "dnm-vol1";
const NAME = "DARKNET MARKETS VOL.1";
const PRICE = 45;                                    // €
const MAXQ = 5;                                      // copies per order
const EXTRA = 3;                                     // € shipping for each extra copy in the same parcel
const SHIP = { EU: ["EU", 10], WORLD: ["Rest of world", 15] };
const EU = "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" ");
const COUNTRIES = "AD AE AL AM AR AT AU AZ BA BE BG BH BR CA CH CL CN CO CR CY CZ DE DK EE EG ES FI FR GB GE GR HK HR HU ID IE IL IN IS IT JP KR KW KZ LI LT LU LV MA MC MD ME MK MT MX MY NL NO NZ PE PH PL PT QA RO RS SA SE SG SI SK SM TH TR TW UA US UY VN ZA".split(" ");
const zone = c => (EU.includes(c) ? "EU" : "WORLD");

async function stripe(method, path, params) {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params),
  });
  return { ok: r.ok, data: await r.json() };
}

module.exports = async (req, res) => {
  res.setHeader("cache-control", "no-store");
  const ready = !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PUBLISHABLE_KEY);
  if (req.method === "GET") return res.status(200).json({ ready });
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!ready) return res.status(500).json({ error: "not_configured" });

  const b = req.body && typeof req.body === "object" ? req.body : {};
  const s = k => String(b[k] ?? "").trim().slice(0, 200);
  const d = { email: s("email"), name: s("name"), phone: s("phone").slice(0, 30), news: b.news === true, line1: s("line1"), line2: s("line2"), city: s("city"), postal: s("postal"), country: s("country").toUpperCase() };
  if (!/^\S+@\S+\.\S+$/.test(d.email) || !d.name || d.phone.replace(/\D/g, "").length < 6 || !d.line1 || !d.city || !d.postal)
    return res.status(400).json({ error: "missing_details" });
  if (!COUNTRIES.includes(d.country)) return res.status(400).json({ error: "country" });

  const qty = Math.min(MAXQ, Math.max(1, parseInt(b.qty, 10) || 1));
  const z = zone(d.country), [zoneName, base] = SHIP[z];
  const shipping = base + (qty - 1) * EXTRA, item = PRICE * qty, total = item + shipping;
  const p = {
    amount: String(total * 100), currency: "eur",
    "automatic_payment_methods[enabled]": "true",
    description: `${qty} × ${NAME} + shipping (${zoneName})`,
    receipt_email: d.email,
    "shipping[name]": d.name,
    "shipping[phone]": d.phone,
    "shipping[address][line1]": d.line1,
    "shipping[address][city]": d.city,
    "shipping[address][postal_code]": d.postal,
    "shipping[address][country]": d.country,
    "metadata[item]": ITEM, "metadata[qty]": String(qty), "metadata[zone]": z, "metadata[shipping_eur]": String(shipping), "metadata[email]": d.email, "metadata[phone]": d.phone, "metadata[newsletter]": d.news ? "yes" : "no",
  };
  if (d.line2) p["shipping[address][line2]"] = d.line2;

  const r = await stripe("POST", "payment_intents", p);
  if (!r.ok) return res.status(502).json({ error: "stripe" });
  return res.status(200).json({ clientSecret: r.data.client_secret, publishableKey: process.env.STRIPE_PUBLISHABLE_KEY, item, shipping, zone: zoneName, total, qty });
};
