import express from 'express';
import cors from 'cors';
import { PUBLIC, run } from './actions/index.js';
import { login } from './actions/accounts.js';
import { seed } from './seed.js';
import { Fail, db } from './store.js';
import { publicInfo, snapshot } from './view.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// DEMO ONLY. The web app sends the signed-in user id in x-user. A production build needs signed sessions,
// real one-time codes, real digital signatures and a database. No real personal data should be entered.

if (!db.accounts) seed();

const handle = (fn: (req: express.Request) => unknown): express.RequestHandler => (req, res) => {
  try {
    res.json(fn(req));
  } catch (e) {
    if (e instanceof Fail) return void res.status(e.status).json({ error: e.message });
    console.error(e);
    res.status(500).json({ error: 'Something went wrong' });
  }
};

app.get('/api/public', handle(() => publicInfo()));

app.get('/api/state', handle((req) => {
  const id = req.header('x-user');
  if (!id) return snapshot(null);
  const a = db.accounts.find((x) => x.id === id && x.active);
  if (!a) throw new Fail('Please sign in again', 401);
  // until the temporary password is replaced, nothing else is shown
  if (a.mustReset) return { ...snapshot(null), me: a };
  return snapshot(a);
}));

app.post('/api/login', handle((req) => login(String(req.body?.username ?? ''), String(req.body?.password ?? ''))));

app.post('/api/act/:name', handle((req) => {
  const name = String(req.params.name);
  return run(name, req.body ?? {}, PUBLIC.has(name) ? '' : String(req.header('x-user') ?? ''));
}));

export default app;
