/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useRef, useEffect } from "react";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";
const TOKEN = process.env.NEXT_PUBLIC_API_TOKEN ?? "demo";

function wsUrlFromHttp(httpBase: string) {
  // http -> ws, https -> wss
  return httpBase.startsWith("https")
    ? httpBase.replace("https", "wss")
    : httpBase.replace("http", "ws");
}

interface TickState {
  [symbol: string]: {
    price: number;
    ts: string;
  };
}

export default function Home() {
  const [orders, setOrders] = useState<Array<any>>([]);
  const [loadingOrders, setLoadingOrders] = useState<boolean>(false);
  const [wsStatus, setWsStatus] = useState<string>("disconnected");
  const [ticks, setTicks] = useState<TickState>({});
  const [stockPrices, setStockPrices] = useState<{ [key: string]: number }>({});
  const wsRef = useRef<WebSocket | null>(null);
  useEffect(() => {
    loadOrders();
    connectWebSocket();
    return () => {
      wsRef.current?.close();
    };
  }, []);

  const loadOrders = async () => {
    setLoadingOrders(true);
    try {
      const res = await fetch(`${API}/orders`, {
        headers: { Authorization: `Bearer ${TOKEN}` },
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(
          `Failed to fetch orders: ${res.status} ${res.statusText}`
        );
      }
      const data = await res.json();
      console.log(data);
      setOrders(data);
    } catch (error) {
      console.error("Failed to load orders:", error);
    } finally {
      setLoadingOrders(false);
    }
  };

  const connectWebSocket = () => {
    setWsStatus("connecting");
    const url = `${wsUrlFromHttp(API)}/ws/ticker`;
    const ws = new WebSocket(url);

    wsRef.current = ws;
    ws.onopen = () => setWsStatus("open");
    ws.onclose = (e) => {
      console.log("WebSocket closed:", e);
      setWsStatus("closed");
    };
    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        if (message.type === "tick") {
          setTicks((prevTicks) => ({
            ...prevTicks,
            [message.symbol]: { price: Number(message.price), ts: message.ts },
          }));
        }
      } catch (error) {
        console.error("Error parsing WebSocket message:", error);
      }
    };
  };

  useEffect(() => {
    console.log("Updated ticks:", ticks);
  }, [ticks]);
  const symbols = Object.keys(ticks).sort();
  return (
    <main>
      <h1>Orders</h1>
      {loadingOrders ? (
        <p>Loading orders...</p>
      ) : (
        <ul>
          {orders.map((order) => (
            <li key={order.id}>
              {order.id}: {order.symbol} - {order.quantity} @ ${order.price}
            </li>
          ))}
        </ul>
      )}
      <h1>Live Ticks (WebSocket: {wsStatus})</h1>
      <ul>
        {symbols.map((sym) => (
          <div
            key={sym}
            style={{ border: "1px solid #ddd", borderRadius: 8, padding: 12 }}
          >
            <div style={{ fontWeight: 700 }}>{sym}</div>
            <div style={{ fontSize: 24 }}>{ticks[sym].price.toFixed(2)}</div>
            <div style={{ fontSize: 12, color: "#666" }}>
              {new Date(ticks[sym].ts).toLocaleTimeString()}
            </div>
          </div>
        ))}
      </ul>
      <button
        className="bg-amber-700 m-5 border border-amber-50 p-5"
        onClick={loadOrders}
        disabled={loadingOrders}
      >
        Reload Orders
      </button>
      <button
        className="bg-blue-500 m-5 border border-amber-50 p-5"
        onClick={connectWebSocket}
        disabled={wsStatus === "open"}
      >
        Connect WebSocket
      </button>
    </main>
  );
}
