const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const PORT = process.env.PORT || 5602;
const HOST = process.env.HOST || "0.0.0.0";
const DEFAULT_DATA_DIR = path.join(ROOT, "data");
const DATA_DIR = process.env.DATA_DIR || DEFAULT_DATA_DIR;
const PUBLIC_DIR = path.join(ROOT, "public");
let dbPath = path.join(DATA_DIR, "ledger.json");

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8"
};

const seedData = {
  customers: [
    {
      id: "cust_1001",
      name: "Aarav Traders",
      phone: "9876543210",
      address: "Main Bazaar",
      createdAt: new Date().toISOString()
    },
    {
      id: "cust_1002",
      name: "Meera Stores",
      phone: "9123456780",
      address: "Station Road",
      createdAt: new Date().toISOString()
    }
  ],
  entries: [
    {
      id: "entry_1001",
      customerId: "cust_1001",
      date: new Date().toISOString().slice(0, 10),
      type: "debit",
      amount: 2450,
      description: "Grocery stock purchase",
      createdAt: new Date().toISOString()
    },
    {
      id: "entry_1002",
      customerId: "cust_1001",
      date: new Date().toISOString().slice(0, 10),
      type: "credit",
      amount: 1000,
      description: "Cash payment",
      createdAt: new Date().toISOString()
    },
    {
      id: "entry_1003",
      customerId: "cust_1002",
      date: new Date().toISOString().slice(0, 10),
      type: "debit",
      amount: 1280,
      description: "Monthly goods",
      createdAt: new Date().toISOString()
    }
  ]
};

function ensureDatabase() {
  try {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  } catch (error) {
    if (process.env.DATA_DIR) {
      console.warn(`Could not write to DATA_DIR (${process.env.DATA_DIR}). Falling back to ${DEFAULT_DATA_DIR}.`);
      dbPath = path.join(DEFAULT_DATA_DIR, "ledger.json");
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    } else {
      throw error;
    }
  }

  if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify(seedData, null, 2));
  }
}

function readDb() {
  ensureDatabase();
  return JSON.parse(fs.readFileSync(dbPath, "utf8"));
}

function writeDb(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body is too large."));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON body."));
      }
    });
  });
}

function id(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeText(value) {
  return String(value || "").trim();
}

function amountValue(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : NaN;
}

function buildState(db) {
  const balances = db.entries.reduce((map, entry) => {
    const current = map.get(entry.customerId) || { debit: 0, credit: 0, balance: 0 };
    if (entry.type === "debit") current.debit += entry.amount;
    if (entry.type === "credit") current.credit += entry.amount;
    current.balance = current.debit - current.credit;
    map.set(entry.customerId, current);
    return map;
  }, new Map());

  const customers = db.customers
    .map((customer) => ({
      ...customer,
      totals: balances.get(customer.id) || { debit: 0, credit: 0, balance: 0 }
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const entries = db.entries
    .map((entry) => ({
      ...entry,
      customerName: db.customers.find((customer) => customer.id === entry.customerId)?.name || "Unknown customer"
    }))
    .sort((a, b) => `${b.date}${b.createdAt}`.localeCompare(`${a.date}${a.createdAt}`));

  const totals = customers.reduce(
    (sum, customer) => {
      sum.debit += customer.totals.debit;
      sum.credit += customer.totals.credit;
      sum.balance += customer.totals.balance;
      return sum;
    },
    { debit: 0, credit: 0, balance: 0 }
  );

  return { customers, entries, totals };
}

async function handleApi(req, res, url) {
  const db = readDb();

  if (req.method === "GET" && url.pathname === "/api/state") {
    sendJson(res, 200, buildState(db));
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/customers") {
    const body = await readBody(req);
    const name = normalizeText(body.name);
    if (!name) {
      sendJson(res, 400, { error: "Customer name is required." });
      return;
    }

    const customer = {
      id: id("cust"),
      name,
      phone: normalizeText(body.phone),
      address: normalizeText(body.address),
      createdAt: new Date().toISOString()
    };
    db.customers.push(customer);
    writeDb(db);
    sendJson(res, 201, customer);
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/entries") {
    const body = await readBody(req);
    const customer = db.customers.find((item) => item.id === body.customerId);
    const type = body.type === "credit" ? "credit" : "debit";
    const amount = amountValue(body.amount);
    const date = normalizeText(body.date) || new Date().toISOString().slice(0, 10);

    if (!customer) {
      sendJson(res, 400, { error: "Select a valid customer." });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      sendJson(res, 400, { error: "Amount must be greater than 0." });
      return;
    }

    const entry = {
      id: id("entry"),
      customerId: customer.id,
      date,
      type,
      amount,
      description: normalizeText(body.description),
      createdAt: new Date().toISOString()
    };
    db.entries.push(entry);
    writeDb(db);
    sendJson(res, 201, entry);
    return;
  }

  const entryDeleteMatch = url.pathname.match(/^\/api\/entries\/([^/]+)$/);
  if (req.method === "DELETE" && entryDeleteMatch) {
    const before = db.entries.length;
    db.entries = db.entries.filter((entry) => entry.id !== entryDeleteMatch[1]);
    if (db.entries.length === before) {
      sendJson(res, 404, { error: "Entry not found." });
      return;
    }
    writeDb(db);
    sendJson(res, 200, { ok: true });
    return;
  }

  sendJson(res, 404, { error: "API route not found." });
}

function serveStatic(req, res, url) {
  const requested = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
  const filePath = path.resolve(PUBLIC_DIR, requested);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream" });
    res.end(content);
  });
}

ensureDatabase();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    serveStatic(req, res, url);
  } catch (error) {
    sendJson(res, 500, { error: error.message || "Unexpected server error." });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Shop Ledger is running at http://${HOST}:${PORT}`);
});
