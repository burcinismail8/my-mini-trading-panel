import "dotenv/config";
import express from "express";
import cors from "cors";
import http from "http";
import { WebSocketServer } from "ws";
import { v4 as uuidv4 } from "uuid";
import { ok } from "assert";
import { type } from "os";

//1. Configuration
const PORT = process.env.PORT || 5000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:3000";
const STATIC_BEARER = process.env.API_TOKEN || "demo";

const SYMBOLS = [
  "AAPL",
  "MSFT",
  "AMZN",
  "GOOG",
  "META",
  "TSLA",
  "NVDA",
  "NFLX",
];

//2. Express App Setup
const app = express();
app.use(express.json());
app.use(
  cors({
    origin: CLIENT_ORIGIN,
  })
); // Enable CORS for the client origin

//Bearer Token Middleware
app.use((req, res, next) => {
  const auth = req.get("Authorization");
  const token = auth.startsWith("Bearer ") ? auth.slice(7, auth.length) : null;
  if (!token || token !== STATIC_BEARER) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  next();
});

//3. API Endpoints
const orders = [];

// Validate Order Input
function validateOrder(order) {
  const errors = [];
  const { symbol, side, qty } = order;
  if (!SYMBOLS.includes(symbol)) errors.push("Invalid symbol");
  if (!["buy", "sell"].includes(side)) errors.push("Invalid side");
  const n = Number(qty);
  if (!Number.isInteger(n) || n <= 0)
    errors.push("Quantity must be a positive integer");
  return { ok: errors.length === 0, errors };
}

// Create Order Endpoint
app.post("/orders", (req, res) => {
  const { ok, errors } = validateOrder(req.body);
  if (!ok) return res.status(400).json({ message: "Invalid order", errors });

  const { symbol, side, qty } = req.body;
  const order = {
    id: uuidv4(),
    symbol,
    side,
    qty: Number(qty),
    ts: new Date().toISOString(),
  };

  orders.push(order);
  res.status(201).json(order);
});

// Get Orders Endpoint
app.get("/orders", (req, res) => {
  res.json(orders);
});

//4. WebSocket Server Setup
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws/ticker" });

const prices = {};
SYMBOLS.forEach((s) => (prices[s] = 100 + Math.random() * 100)); //Random initial prices

function stepPrice(price) {
  const delta = (Math.random() - 0.5) * 0.8; // +/-0.4
  const next = Math.max(1, price + delta); // Price can't go below 1
  return Math.round(next * 100) / 100; // Round to 2 decimals
}

function broadcast(obj) {
  const msg = JSON.stringify(obj);

  wss.clients.forEach((client) => {
    if (client.readyState === client.OPEN) {
      client.send(msg);
    }
  });
}

function heartbeat() {
  this.isAlive = true;
} // Used to detect dead connections

wss.on("connection", (ws) => {
  ws.isAlive = true;
  ws.on("pong", heartbeat);

  ws.send(
    JSON.stringify({
      type: "welcome",
      message: "Connected to ticker WebSocket",
    })
  );
  SYMBOLS.forEach((symbol) => {
    ws.send(
      JSON.stringify({
        type: "tick",
        symbol: symbol,
        price: prices[symbol],
        ts: new Date().toISOString(),
      })
    );
  });
});

const interval = setInterval(() => {
  const shuffled = [...SYMBOLS].sort(() => Math.random() - 0.5);
  const pick = shuffled.slice(0, 4);
  pick.forEach((symbol) => {
    prices[symbol] = stepPrice(prices[symbol]); // Update price
    broadcast({
      type: "tick",
      symbol: symbol,
      price: prices[symbol],
      ts: new Date().toISOString(),
    }); // Broadcast new price
  });
}, 1000);

const pingInterval = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
}, 1000);

wss.on("close", () => {
  clearInterval(interval);
  clearInterval(pingInterval);
});

//5. Start Server
server.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
  console.log("WS endpoint: ws://localhost:" + PORT + "/ws/ticker");
});
