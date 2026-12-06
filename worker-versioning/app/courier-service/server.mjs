// Parcel Pigeon's courier pricing service.
// A stand-in for "some other team's API": it lives outside your Temporal app,
// it can be slow, and it can go down. Stop it with Ctrl+C whenever a lesson asks you to.
import http from 'node:http';

const PORT = Number(process.env.COURIER_PORT ?? 4545);

const ZONES = {
  harbor: { price: '$8.00', eta: '30 minutes' },
  midtown: { price: '$11.50', eta: '45 minutes' },
  uplands: { price: '$16.25', eta: '70 minutes' },
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname === '/zones') {
    // Every zone the courier delivers to. Tests use it to check code that handles each zone.
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ zones: Object.keys(ZONES) }));
  }
  if (url.pathname !== '/quote') {
    res.writeHead(404, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ error: 'Try GET /quote?zone=harbor or GET /zones' }));
  }
  const zone = (url.searchParams.get('zone') ?? '').toLowerCase();
  const quote = ZONES[zone];
  if (!quote) {
    console.log(`[courier] 400 unknown zone "${zone}"`);
    res.writeHead(400, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ error: `Unknown zone "${zone}". Zones: ${Object.keys(ZONES).join(', ')}` }));
  }
  console.log(`[courier] 200 quote for ${zone}: ${quote.price}, ${quote.eta}`);
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ zone, ...quote }));
});

server.listen(PORT, () => {
  console.log(`[courier] Courier service listening on http://localhost:${PORT}`);
  console.log(`[courier] Try: curl "http://localhost:${PORT}/quote?zone=harbor"`);
});
