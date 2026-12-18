require("dotenv").config();
const express = require("express");
const path = require("path");
const { createClient } = require("@supabase/supabase-js");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const required = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const missing = required.filter(k => !process.env[k]);
let supabase = null;
if (!missing.length) {
  supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}
const ready = (req, res, next) => {
  if (!supabase) return res.status(503).json({ error: "Server is not configured. Add Supabase environment variables." });
  next();
};
const getUser = async (req) => {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  return error ? null : data.user;
};
const requireUser = async (req, res, next) => {
  const user = await getUser(req);
  if (!user) return res.status(401).json({ error: "Please log in first." });
  req.user = user;
  next();
};

app.get("/api/config", (req, res) => res.json({
  supabaseUrl: process.env.SUPABASE_URL || "",
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "",
  configured: !!(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY)
}));

app.get("/api/health", (req, res) => res.json({ ok: true, service: "SmartBazar API", databaseConfigured: !!supabase }));

app.get("/api/products", ready, async (req, res) => {
  const q = String(req.query.q || "").trim();
  const category = String(req.query.category || "").trim();
  let query = supabase.from("products").select("id,title,description,price,image_url,category,stock,seller_id,created_at").eq("status", "active").order("created_at", { ascending: false }).limit(100);
  if (q) query = query.ilike("title", `%${q}%`);
  if (category && category !== "All") query = query.eq("category", category);
  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json(data || []);
});

app.post("/api/products", ready, requireUser, async (req, res) => {
  const { title, description = "", price, image_url = "", category = "Other", stock = 1 } = req.body || {};
  if (!title || !Number.isFinite(Number(price)) || Number(price) <= 0) return res.status(400).json({ error: "Enter a product name and a valid price." });
  const row = { title: String(title).slice(0,120), description: String(description).slice(0,2000), price: Number(price), image_url: String(image_url).slice(0,1000), category: String(category).slice(0,60), stock: Math.max(0, Math.floor(Number(stock))), seller_id: req.user.id };
  const { data, error } = await supabase.from("products").insert(row).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(data);
});

app.post("/api/orders", ready, requireUser, async (req, res) => {
  const { items, customer_name, phone, address, payment_method = "COD" } = req.body || {};
  if (!Array.isArray(items) || !items.length || !customer_name || !phone || !address) return res.status(400).json({ error: "Complete checkout details and add items to your cart." });
  if (payment_method !== "COD") return res.status(400).json({ error: "Online payment is not enabled yet. Use Cash on Delivery for now." });
  const ids = items.map(x => String(x.id));
  const { data: products, error: productError } = await supabase.from("products").select("id,title,price,stock").in("id", ids).eq("status", "active");
  if (productError) return res.status(400).json({ error: productError.message });
  const map = new Map((products || []).map(p => [p.id, p]));
  let total = 0;
  const normalized = [];
  for (const item of items) {
    const p = map.get(String(item.id));
    const qty = Math.max(1, Math.min(50, Math.floor(Number(item.quantity) || 1)));
    if (!p || p.stock < qty) return res.status(400).json({ error: `Insufficient stock for ${p ? p.title : "a selected item"}.` });
    total += Number(p.price) * qty;
    normalized.push({ product_id: p.id, title: p.title, unit_price: p.price, quantity: qty });
  }
  const { data: order, error } = await supabase.from("orders").insert({
    customer_id: req.user.id, customer_name: String(customer_name).slice(0,120),
    phone: String(phone).slice(0,40), address: String(address).slice(0,1000),
    payment_method: "COD", total_amount: total, status: "pending", items: normalized
  }).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.status(201).json(order);
});

app.get("/api/my-orders", ready, requireUser, async (req, res) => {
  const { data, error } = await supabase.from("orders").select("*").eq("customer_id", req.user.id).order("created_at", { ascending: false });
  if (error) return res.status(400).json({ error: error.message });
  res.json(data || []);
});

app.get("/api/my-products", ready, requireUser, async (req, res) => {
  const { data, error } = await supabase.from("products").select("*").eq("seller_id", req.user.id).order("created_at", { ascending: false });
  if (error) return res.status(400).json({ error: error.message });
  res.json(data || []);
});

app.get("/api/admin/overview", ready, requireUser, async (req, res) => {
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", req.user.id).single();
  if (!profile || profile.role !== "admin") return res.status(403).json({ error: "Admin access only." });
  const [users, products, orders] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase.from("orders").select("id,total_amount,status,created_at")
  ]);
  res.json({ users: users.count || 0, products: products.count || 0, orders: orders.data || [] });
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
const port = process.env.PORT || 8787;
app.listen(port, () => console.log(`SmartBazar running on ${port}`));
