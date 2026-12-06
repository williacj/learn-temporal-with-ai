// Parcel Pigeon's courier service: prices, and finding a courier for a booking.
// A stand-in for "some other team's API": it lives outside your Temporal app,
// it can be slow, and it can go down. Stop it with Ctrl+C whenever a lesson asks you to.
import http from 'node:http';

const PORT = Number(process.env.COURIER_PORT ?? 4545);
const ASK_SECONDS = 2; // how long a courier takes to answer a dispatch request

const ZONES = {
  harbor: { price: '$8.00', eta: '30 minutes' },
  midtown: { price: '$11.50', eta: '45 minutes' },
  uplands: { price: '$16.25', eta: '70 minutes' },
};

// Which courier (1 to 5) is free in each zone today. Nobody is free in uplands.
const FREE_COURIER = { harbor: 5, midtown: 3, uplands: undefined };

const assignments = new Map(); // order ID -> { order, zone, courier, at }

const now = () => new Date().toISOString().slice(11, 19);
const log = (line) => console.log(`${now()} [courier] ${line}`);

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body) + '\n');
}

function quote(url, res) {
  const zone = (url.searchParams.get('zone') ?? '').toLowerCase();
  const found = ZONES[zone];
  if (!found) {
    log(`400 unknown zone "${zone}"`);
    return send(res, 400, { error: `Unknown zone "${zone}". Zones: ${Object.keys(ZONES).join(', ')}` });
  }
  log(`200 quote for ${zone}: ${found.price}, ${found.eta}`);
  send(res, 200, { zone, ...found });
}

// Asks one courier to take one order. The answer comes after a couple of seconds.
function dispatch(url, res) {
  const zone = (url.searchParams.get('zone') ?? '').toLowerCase();
  const courier = Number(url.searchParams.get('courier'));
  const order = url.searchParams.get('order') ?? '';
  if (!(zone in ZONES) || !Number.isInteger(courier) || courier < 1 || courier > 5 || !order) {
    log(`400 bad dispatch request: zone "${zone}", courier "${url.searchParams.get('courier')}", order "${order}"`);
    return send(res, 400, { error: 'Use GET /dispatch?zone=<zone>&courier=<1-5>&order=<order ID>' });
  }
  log(`asking courier ${courier} in ${zone} to take ${order}...`);
  const timer = setTimeout(() => {
    const held = assignments.get(order);
    const accepted = held ? held.courier === courier : FREE_COURIER[zone] === courier;
    if (accepted && !held) assignments.set(order, { order, zone, courier, at: now() });
    log(`courier ${courier} ${accepted ? 'ACCEPTED' : 'declined'} ${order}`);
    send(res, 200, { order, courier, accepted });
  }, ASK_SECONDS * 1000);
  // If the caller hangs up before the answer (a crash, or a canceled request), nobody is held.
  res.on('close', () => {
    if (!res.writableFinished) {
      clearTimeout(timer);
      log(`caller hung up while asking courier ${courier} about ${order}; nothing held`);
    }
  });
}

function release(url, res) {
  const order = url.searchParams.get('order') ?? '';
  const held = assignments.get(order);
  assignments.delete(order);
  // Safe to repeat: releasing an order with no courier just says so.
  log(held ? `released courier ${held.courier} from ${order}` : `release ${order}: no courier was held`);
  send(res, 200, { order, released: Boolean(held), courier: held?.courier ?? null });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (req.method === 'GET' && url.pathname === '/quote') return quote(url, res);
  if (req.method === 'GET' && url.pathname === '/dispatch') return dispatch(url, res);
  if (req.method === 'POST' && url.pathname === '/release') return release(url, res);
  if (req.method === 'GET' && url.pathname === '/assignments') return send(res, 200, [...assignments.values()]);
  send(res, 404, { error: 'Try GET /quote?zone=harbor' });
});

server.listen(PORT, () => {
  log(`Courier service listening on http://localhost:${PORT}`);
  log(`Try: curl "http://localhost:${PORT}/quote?zone=harbor"`);
});
