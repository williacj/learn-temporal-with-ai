// Parcel Pigeon's card processor, as seen from our side.
// A stand-in for another company's payment API: it lives outside your Temporal app, it has bad
// minutes, it rate-limits, and it declines cards. No real cards and no real money: a "card" here
// is a reference to a card on file, such as card-1111.
//
// Change how it behaves with:  curl -X POST "http://localhost:4546/mode?set=<mode>"
//   normal  every request is handled
//   hiccup  the next 2 requests get HTTP 503, then it goes back to normal by itself
//   busy    HTTP 429 (with Retry-After) for 20 seconds, then back to normal by itself
//   down    HTTP 503 until you set another mode
//   slow    does the work, then takes 8 seconds to reply
// See the ledger with:  curl -s "http://localhost:4546/charges"
import http from 'node:http';

const PORT = Number(process.env.PAYMENT_PORT ?? 4546);
const MODES = ['normal', 'hiccup', 'busy', 'down', 'slow'];
const BUSY_SECONDS = 20;
const SLOW_SECONDS = 8;

// Cards on file. Anything else is unknown.
const CARDS = { 'card-1111': 'approve', 'card-0002': 'decline' };

let mode = 'normal';
let hiccupsLeft = 0;
let busyUntil = 0;
let nextChargeNumber = 1;
const charges = []; // the ledger, oldest first
const chargesByKey = new Map(); // Idempotency-Key -> charge

const now = () => new Date().toISOString().slice(11, 19);
const log = (line) => console.log(`${now()} [payments] ${line}`);

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body) + '\n');
}

// The ledger, one charge per line, so it reads well in a terminal.
function sendLedger(res, list) {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(list.length === 0 ? '[]\n' : `[\n${list.map((c) => '  ' + JSON.stringify(c)).join(',\n')}\n]\n`);
}

async function readJson(req) {
  let text = '';
  for await (const chunk of req) text += chunk;
  try {
    return JSON.parse(text || '{}');
  } catch {
    return undefined;
  }
}

// Applies the current mode. Returns true if the request was turned away.
function turnedAway(res, what) {
  if (mode === 'busy' && Date.now() >= busyUntil) {
    mode = 'normal';
    log('busy period over; mode is normal again');
  }
  if (mode === 'down') {
    log(`503 ${what} (mode down)`);
    send(res, 503, { error: 'processor_unavailable', message: 'The card processor is unavailable' });
    return true;
  }
  if (mode === 'hiccup' && hiccupsLeft > 0) {
    hiccupsLeft -= 1;
    log(`503 ${what} (mode hiccup, ${hiccupsLeft} left)`);
    if (hiccupsLeft === 0) mode = 'normal';
    send(res, 503, { error: 'processor_unavailable', message: 'The card processor had a hiccup' });
    return true;
  }
  if (mode === 'busy') {
    const wait = Math.ceil((busyUntil - Date.now()) / 1000);
    log(`429 ${what} (mode busy, ${wait}s left)`);
    send(res, 429, { error: 'rate_limited', message: `Too many requests; retry after ${wait} seconds` },
      { 'retry-after': String(wait) });
    return true;
  }
  return false;
}

// In slow mode the work is already done when the reply is delayed, like a reply lost on the way back.
function reply(res, status, body) {
  if (mode === 'slow') {
    setTimeout(() => {
      if (!res.writableEnded && !res.destroyed) send(res, status, body);
    }, SLOW_SECONDS * 1000);
  } else {
    send(res, status, body);
  }
}

async function charge(req, res) {
  const body = await readJson(req);
  const { reference, customer, card, amountCents } = body ?? {};
  if (!body || typeof reference !== 'string' || !Number.isInteger(amountCents)) {
    log('400 charge with a malformed body');
    return send(res, 400, { error: 'bad_request', message: 'Send JSON: { reference, customer, card, amountCents }' });
  }
  const what = `charge ${reference}`;
  if (turnedAway(res, what)) return;

  const key = req.headers['idempotency-key'];
  if (key && chargesByKey.has(key)) {
    const original = chargesByKey.get(key);
    log(`200 ${what}: replayed ${original.id} for key ${key} (no new charge)`);
    return send(res, 200, { ...original, replayed: true });
  }
  const outcome = CARDS[card];
  if (outcome === undefined) {
    log(`404 ${what}: unknown card "${card ?? ''}"`);
    return reply(res, 404, { error: 'unknown_card', message: `No card "${card ?? ''}" on file` });
  }
  if (outcome === 'decline') {
    log(`402 ${what}: ${card} declined`);
    return reply(res, 402, { error: 'card_declined', message: `Card ${card} was declined` });
  }
  const record = {
    id: `ch_${nextChargeNumber++}`,
    reference,
    customer,
    card,
    amountCents,
    refunded: false,
    at: now(),
  };
  charges.push(record);
  if (key) chargesByKey.set(key, record);
  log(`200 ${what}: ${record.id} for ${amountCents} cents on ${card}${key ? ` (key ${key})` : ''}` +
    (mode === 'slow' ? `; replying in ${SLOW_SECONDS}s` : ''));
  reply(res, 200, { ...record, replayed: false });
}

async function refund(req, res) {
  const body = await readJson(req);
  const reference = body?.reference;
  if (typeof reference !== 'string') {
    log('400 refund with a malformed body');
    return send(res, 400, { error: 'bad_request', message: 'Send JSON: { reference }' });
  }
  const what = `refund ${reference}`;
  if (turnedAway(res, what)) return;
  // Refunds every charge for this order that isn't refunded yet. Safe to repeat.
  const refunded = charges.filter((c) => c.reference === reference && !c.refunded);
  for (const c of refunded) c.refunded = true;
  log(`200 ${what}: refunded ${refunded.length} charge(s)${refunded.length ? ` (${refunded.map((c) => c.id).join(', ')})` : ''}`);
  reply(res, 200, { reference, refunded: refunded.length });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (req.method === 'POST' && url.pathname === '/charges') return charge(req, res);
  if (req.method === 'POST' && url.pathname === '/refunds') return refund(req, res);
  if (req.method === 'GET' && url.pathname === '/charges') {
    const reference = url.searchParams.get('reference');
    return sendLedger(res, reference ? charges.filter((c) => c.reference === reference) : charges);
  }
  if (req.method === 'POST' && url.pathname === '/mode') {
    const next = url.searchParams.get('set');
    if (!MODES.includes(next)) {
      return send(res, 400, { error: 'bad_mode', message: `Modes: ${MODES.join(', ')}` });
    }
    mode = next;
    hiccupsLeft = next === 'hiccup' ? 2 : 0;
    busyUntil = next === 'busy' ? Date.now() + BUSY_SECONDS * 1000 : 0;
    log(`mode set to ${mode}`);
    return send(res, 200, { mode });
  }
  if (req.method === 'GET' && url.pathname === '/health') {
    if (mode === 'busy' && Date.now() >= busyUntil) mode = 'normal';
    return send(res, 200, { service: 'parcel-pigeon-payments', mode });
  }
  send(res, 404, { error: 'not_found', message: 'Try POST /charges, POST /refunds, GET /charges, POST /mode?set=<mode>, GET /health' });
});

server.listen(PORT, () => {
  log(`Payment service listening on http://localhost:${PORT} (mode normal)`);
  log(`Try: curl -s "http://localhost:${PORT}/health"`);
});
