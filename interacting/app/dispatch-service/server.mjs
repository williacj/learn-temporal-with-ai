// Parcel Pigeon's dispatch board (you start it in lesson 5.2).
// Another team's service: bookings post delivery jobs here, and couriers accept or decline them.
// It has no Temporal code in it. It keeps jobs in memory, so restarting it forgets every job.
import http from 'node:http';

const PORT = Number(process.env.DISPATCH_PORT ?? 4546);

// Job ID -> { id, zone, instructions, status, courier, taskToken }
// status: open | accepted | declined | withdrawn
const jobs = new Map();

// What callers see. The task token is left out on purpose: it's a secret (lesson 6.1).
const publicView = ({ taskToken, ...job }) => ({ ...job, hasTaskToken: Boolean(taskToken) });

const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body, null, 2) + '\n');
};

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (err) {
        reject(err);
      }
    });
  });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  let parts; // e.g. ['jobs', 'delivery-order-1', 'accept']
  try {
    parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return send(res, 400, { error: 'Bad URL' });
  }

  if (parts[0] !== 'jobs' || parts.length > 3) {
    return send(res, 404, { error: 'Try GET /jobs' });
  }

  // GET /jobs: the open jobs
  if (parts.length === 1 && req.method === 'GET') {
    return send(res, 200, [...jobs.values()].filter((j) => j.status === 'open').map(publicView));
  }

  // POST /jobs {id, zone, instructions?, taskToken?}: post a job
  if (parts.length === 1 && req.method === 'POST') {
    let body;
    try {
      body = await readBody(req);
    } catch {
      return send(res, 400, { error: 'Body must be JSON' });
    }
    if (!body.id || !body.zone) {
      return send(res, 400, { error: 'A job needs an id and a zone' });
    }
    const existing = jobs.get(body.id);
    if (!existing) {
      jobs.set(body.id, {
        id: body.id,
        zone: body.zone,
        instructions: body.instructions,
        status: 'open',
        courier: undefined,
        taskToken: body.taskToken,
      });
      console.log(`[dispatch] job ${body.id} posted (${body.zone})`);
    } else if (existing.status === 'open') {
      // Posting the same job again (a retried Activity) doesn't make a second job.
      // A new task token replaces the old one, so accepting completes the attempt that is waiting now.
      if (body.taskToken) existing.taskToken = body.taskToken;
      console.log(`[dispatch] job ${body.id} re-posted (new attempt)`);
    }
    return send(res, 200, publicView(jobs.get(body.id)));
  }

  const job = jobs.get(parts[1]);
  if (!job) {
    return send(res, 404, { error: `No job ${parts[1]}` });
  }

  // GET /jobs/<id>: one job
  if (parts.length === 2 && req.method === 'GET') {
    return send(res, 200, publicView(job));
  }

  // DELETE /jobs/<id>: withdraw a job nobody needs any more
  if (parts.length === 2 && req.method === 'DELETE') {
    if (job.status === 'open') {
      job.status = 'withdrawn';
      console.log(`[dispatch] job ${job.id} withdrawn`);
    }
    return send(res, 200, publicView(job));
  }

  // POST /jobs/<id>/accept?courier=Rosa and POST /jobs/<id>/decline?courier=Rosa
  if (parts.length === 3 && req.method === 'POST' && (parts[2] === 'accept' || parts[2] === 'decline')) {
    const courier = url.searchParams.get('courier');
    if (!courier) {
      return send(res, 400, { error: 'Say who you are: ?courier=<name>' });
    }
    if (job.status !== 'open') {
      return send(res, 409, { error: `Job ${job.id} is ${job.status}`, ...publicView(job) });
    }
    job.status = parts[2] === 'accept' ? 'accepted' : 'declined';
    job.courier = courier;
    console.log(`[dispatch] job ${job.id} ${job.status} by ${courier}`);
    // The courier's app gets the token back, so it can tell Temporal (lesson 6.1).
    return send(res, 200, { ...publicView(job), taskToken: job.taskToken });
  }

  return send(res, 404, { error: 'Unknown request' });
});

server.listen(PORT, () => {
  console.log(`[dispatch] Dispatch board listening on http://localhost:${PORT}`);
  console.log(`[dispatch] Open jobs: curl http://localhost:${PORT}/jobs`);
});
