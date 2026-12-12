// POST /api/newsletter keeps the address as a Stripe customer marked newsletter=yes, so the list lives in one place
// (Stripe → Customers, filter by metadata) and needs no separate database.
module.exports = async (req, res) => {
  res.setHeader("cache-control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return res.status(503).json({ error: "not_configured" });
  const b = req.body && typeof req.body === "object" ? req.body : {};
  const email = String(b.email ?? "").trim().toLowerCase().slice(0, 200);
  const source = String(b.source ?? "page").slice(0, 40);
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: "email" });
  const call = (method, path, params) => fetch(`https://api.stripe.com/v1/${path}`, {
    method, headers: { authorization: `Bearer ${key}`, "content-type": "application/x-www-form-urlencoded" },
    body: method === "GET" ? undefined : new URLSearchParams(params),
  }).then(async r => ({ ok: r.ok, data: await r.json() }));
  const found = await call("GET", `customers?limit=1&email=${encodeURIComponent(email)}`);
  if (!found.ok) return res.status(502).json({ error: "stripe" });
  const id = found.data.data && found.data.data[0] && found.data.data[0].id;
  const meta = { "metadata[newsletter]": "yes", "metadata[source]": source };
  const r = id ? await call("POST", `customers/${id}`, meta) : await call("POST", "customers", { email, ...meta });
  if (!r.ok) return res.status(502).json({ error: "stripe" });
  return res.status(200).json({ ok: true });
};
