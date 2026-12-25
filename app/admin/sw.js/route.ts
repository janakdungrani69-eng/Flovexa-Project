const SW_SCRIPT = `
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.mode !== "navigate") {
    return;
  }

  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith("/admin")) {
    return;
  }

  event.respondWith(
    fetch(req).catch(
      () =>
        new Response(
          \`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Flovexa Admin — Offline</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: #15120f;
      color: #f4efe6;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      text-align: center;
    }
    .card {
      max-width: 340px;
      padding: 28px 22px;
      background: #211c16;
      border: 1px solid rgba(212, 169, 106, 0.28);
      border-radius: 16px;
    }
    .eyebrow {
      font-size: 11px;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #d4a96a;
      margin-bottom: 8px;
    }
    h1 {
      margin: 0 0 10px;
      font-size: 22px;
      font-weight: 600;
    }
    p {
      margin: 0 0 20px;
      font-size: 13px;
      line-height: 1.5;
      color: #c7bdb0;
    }
    button {
      width: 100%;
      padding: 12px 16px;
      border: 0;
      border-radius: 10px;
      background: #d4a96a;
      color: #15120f;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="eyebrow">FLOVEXA ADMIN APP</div>
    <h1>Internet Connection Off</h1>
    <p>Live orders, sales graphs, and coupons require an active internet connection.</p>
    <button onclick="window.location.reload()">Reconnect &amp; Refresh</button>
  </div>
</body>
</html>\`,
          {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          }
        )
    )
  );
});
`;

export async function GET() {
  return new Response(SW_SCRIPT, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/admin",
    },
  });
}
