const { execFileSync, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { Client } = require('pg');
const request = require('supertest');

const backend = path.resolve(__dirname, '..');
const connectionUrl = process.env.TEST_DB_URL;
const signingKey = randomUUID();
const password = 'original-password';
const editor = { fullname: 'Editor Fixture', email: 'editor@example.test', role: 'editor' };
const outsider = { fullname: 'Other Editor', email: 'other@example.test', role: 'editor' };
const admin = { fullname: 'Admin Fixture', email: 'admin@example.test', role: 'admin' };
const draft = { title: 'Broken light', description: 'The streetlight is out', category: 'lighting' };

let api;
let db;
let User;
let Issue;
let databaseUrl;
let users;

jest.setTimeout(30000);

async function newDatabase() {
  if (!connectionUrl) throw new Error('Set TEST_DB_URL to an isolated PostgreSQL test server with CREATEDB permission');
  const url = new URL(connectionUrl);
  const client = new Client({ connectionString: connectionUrl });
  const name = `civiclens_test_${randomUUID().replaceAll('-', '')}`;
  await client.connect();
  try {
    await client.query(`CREATE DATABASE "${name}"`);
  } finally {
    await client.end();
  }
  url.pathname = `/${name}`;
  return url.toString();
}

function migrate(url, ...args) {
  execFileSync(process.execPath, [require.resolve('sequelize-cli/lib/sequelize'), 'db:migrate', ...args], {
    cwd: backend,
    env: { ...process.env, NODE_ENV: 'test', TEST_DB_URL: url },
    stdio: 'pipe',
  });
}

function bearer(user, expiresIn = '1h') {
  return `Bearer ${jwt.sign({ id: user.id }, signingKey, { expiresIn })}`;
}

beforeEach(async () => {
  databaseUrl = await newDatabase();
  process.env.TEST_DB_URL = databaseUrl;
  process.env.JWT_KEY = signingKey;
  process.env.SALT = '4';
  migrate(databaseUrl);
  jest.resetModules();
  db = require('../db').db;
  User = require('../src/models/auth_model').User;
  Issue = require('../src/models/issue_model').Issue;
  api = request(require('../app'));
  const hash = await bcrypt.hash(password, 4);
  users = await Promise.all([editor, outsider, admin].map((user) => User.create({ ...user, password: hash })));
});

afterEach(async () => {
  try {
    if (db) await db.close();
  } finally {
    db = undefined;
    if (connectionUrl) process.env.TEST_DB_URL = connectionUrl;
  }
});

test('B2: fresh migrations enforce vote defaults and preserve issue records after creator deletion', async () => {
  const issue = await Issue.create({ ...draft, createdBy: users[0].id });
  await issue.reload();
  expect(issue.votes).toBe(0);
  const [rows] = await db.query(`
    INSERT INTO issues (title, description, "createdAt", "updatedAt")
    VALUES ('database default', 'verify without the model', NOW(), NOW()) RETURNING votes
  `);
  expect(rows).toEqual([{ votes: 0 }]);
  await expect(db.query('UPDATE issues SET votes = NULL WHERE id = $1', { bind: [issue.id] }))
    .rejects.toMatchObject({ parent: { code: '23502' } });
  await users[0].destroy();
  await issue.reload();
  expect(issue.createdBy).toBeNull();
});

test.each(['unversioned', 'recorded migrations', 'synced columns'])(
  'B2: migrating legacy data preserves rows and backfills votes (%s)',
  async (legacyState) => {
    const url = await newDatabase();
    const client = new Client({ connectionString: url });
    await client.connect();
    try {
      await client.query(`
        CREATE TABLE users (
          id SERIAL PRIMARY KEY, fullname VARCHAR(100) NOT NULL, email VARCHAR(100) NOT NULL UNIQUE,
          password VARCHAR(255) NOT NULL, "createdAt" TIMESTAMPTZ NOT NULL, "updatedAt" TIMESTAMPTZ NOT NULL
        );
        CREATE TABLE issues (
          id SERIAL PRIMARY KEY, title VARCHAR(50) NOT NULL, description VARCHAR(100) NOT NULL,
          category VARCHAR(255), status VARCHAR(255) NOT NULL DEFAULT 'open', votes INTEGER DEFAULT 0,
          "createdAt" TIMESTAMPTZ NOT NULL, "updatedAt" TIMESTAMPTZ NOT NULL
        );
        INSERT INTO users (fullname, email, password, "createdAt", "updatedAt")
        VALUES ('Legacy user', 'legacy@example.test', 'fixture', NOW(), NOW());
        INSERT INTO issues (title, description, votes, "createdAt", "updatedAt")
        VALUES ('legacy null votes', 'preserve this row', NULL, NOW(), NOW()),
               ('legacy existing votes', 'preserve this vote count', 7, NOW(), NOW());
      `);
      if (legacyState === 'recorded migrations') {
        // Simulate a deployed database whose old migrations ran before the baseline existed.
        migrate(url, '--name', '20261129214053-add-role-to-users.js');
        migrate(url, '--name', '20261130050917-add-created-by-to-issues.js');
      }
      if (legacyState === 'synced columns') {
        await client.query(`
          CREATE TYPE enum_users_role AS ENUM ('viewer', 'editor', 'admin');
          ALTER TABLE users ADD COLUMN role enum_users_role NOT NULL DEFAULT 'viewer';
          ALTER TABLE issues ADD COLUMN "createdBy" INTEGER REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE;
        `);
      }
      migrate(url);
      migrate(url);
      const issues = await client.query('SELECT title, votes, "createdBy" FROM issues ORDER BY id');
      expect(issues.rows).toEqual([
        { title: 'legacy null votes', votes: 0, createdBy: null },
        { title: 'legacy existing votes', votes: 7, createdBy: null },
      ]);
      const activity = await client.query(
        'SELECT a.type, a."createdAt" = i."createdAt" AS matches FROM issue_activity a JOIN issues i ON i.id = a."issueId" ORDER BY i.id',
      );
      expect(activity.rows).toEqual([{ type: 'created', matches: true }, { type: 'created', matches: true }]);
      const user = await client.query('SELECT fullname, role FROM users');
      expect(user.rows).toEqual([{ fullname: 'Legacy user', role: 'viewer' }]);
    } finally {
      await client.end();
    }
  },
);

test('B2: a server with an unavailable database fails startup', () => {
  const url = new URL(databaseUrl);
  url.hostname = '127.0.0.1';
  url.port = '1';
  url.search = '';
  const result = spawnSync(process.execPath, ['app.js'], {
    cwd: backend,
    env: { ...process.env, TEST_DB_URL: url.toString(), HOST: '127.0.0.1', PORT: '0' },
    encoding: 'utf8',
    timeout: 5000,
  });
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(1);
  expect(result.stdout).not.toMatch(/listening|running/i);
});

test('startup identifies a missing issue activity migration before listening', async () => {
  const olderDatabase = await newDatabase();
  migrate(olderDatabase, '--to', '20261201000000-enforce-issue-vote-default.js');
  const startup = spawnSync(process.execPath, ['app.js'], {
    cwd: backend,
    env: { ...process.env, TEST_DB_URL: olderDatabase, HOST: '127.0.0.1', PORT: '0' },
    encoding: 'utf8',
    timeout: 5000,
  });
  expect(startup.error).toBeUndefined();
  expect(startup.status).toBe(1);
  expect(startup.stdout).not.toMatch(/listening/i);
  expect(startup.stderr).toMatch(/issue activity schema.*npm run migrate/i);
});

test('B3: invalid IDs, filters, bodies, status, and writable fields return JSON errors', async () => {
  const editorToken = bearer(users[0]);
  const adminToken = bearer(users[2]);
  for (const id of ['0', '-1', '1.2', 'abc', '2147483648']) {
    await api.get(`/issues/${id}`).expect(400);
  }
  await api.get('/issues?category=roads&category=lighting').expect(400);
  await api.get('/issues?status=unknown').expect(400);
  await api.post('/issues').set('Authorization', editorToken).send({ ...draft, title: [] }).expect(400);
  await api.post('/issues').set('Authorization', editorToken).send({ ...draft, description: ' ' }).expect(400);
  await api.post('/issues').set('Authorization', editorToken).send({ ...draft, title: 'İ'.repeat(51) }).expect(400);
  await api.post('/issues').set('Authorization', editorToken).send({ ...draft, category: 'İ'.repeat(128) }).expect(400);
  await api.post('/issues').set('Authorization', editorToken).send({ ...draft, category: 'a\u0000b' }).expect(400);
  await api.post('/auth/register').send({ fullname: 'a\u0000b', email: editor.email, password }).expect(400);
  await api.post('/issues').set('Authorization', editorToken)
    .set('Content-Type', 'application/json').send('{').expect(400).expect('Content-Type', /json/);
  await api.patch('/issues/1/status').set('Authorization', adminToken).send({ status: 'unknown' }).expect(400);
  await api.post('/auth/register').send({ ...editor, password }).expect(400);
  await api.post('/auth/login').send({ email: { value: editor.email }, password }).expect(400);
});

test('B4: registration and first login promote only viewers, and auth uses a verified current user', async () => {
  const signup = { fullname: 'New Viewer', email: 'viewer@example.test', password: 'Viewer12' };
  for (const invalid of ['Viewer1', 'a'.repeat(73), 'Viewer12!', 'Viewer12😀', 'Viewer12\n']) {
    await api.post('/auth/register').send({ ...signup, password: invalid })
      .expect(400, { message: 'Invalid or unsupported field: password' });
  }
  await api.post('/auth/register')
    .send({ ...signup, email: 'long-password@example.test', password: 'a'.repeat(72) })
    .expect(200);
  const created = await api.post('/auth/register').send(signup).expect(200);
  expect(created.body.newUser).toMatchObject({ email: signup.email, role: 'viewer' });
  expect(created.body.newUser).not.toHaveProperty('password');
  await api.post('/auth/register').send(signup).expect(409);
  const token = `Bearer ${created.body.token}`;
  await api.post('/issues').set('Authorization', token).send(draft).expect(403);
  await api.post('/auth/login').send({ email: signup.email, password: 'incorrect' }).expect(403);
  expect((await User.findOne({ where: { email: signup.email } })).role).toBe('viewer');
  await api.post('/auth/login').send({ email: signup.email, password: signup.password })
    .expect(200).expect(({ body }) => expect(body.role).toBe('editor'));
  await api.post('/issues').set('Authorization', token).send(draft).expect(201);

  for (const fixture of [editor, admin]) {
    await api.post('/auth/login').send({ email: fixture.email, password })
      .expect(200).expect(({ body }) => expect(body.role).toBe(fixture.role));
  }
  await api.post('/issues').send(draft).expect(401);
  for (const authorization of [created.body.token, 'Bearer invalid', bearer(users[0], '-1s')]) {
    await api.post('/issues').set('Authorization', authorization).send(draft).expect(401);
  }
  await users[1].destroy();
  await api.post('/issues').set('Authorization', bearer(users[1])).send(draft).expect(401);
});

test('B4: authenticated password change keeps the legacy route and validates the current password', async () => {
  const endpoint = '/auth/resetpassword';
  const authorization = bearer(users[0]);
  const newPassword = 'replacement-password';
  await api.put(endpoint).set('Authorization', authorization).send({ currentPassword: 'wrong', newPassword }).expect(400);
  await api.put(endpoint).set('Authorization', authorization).send({ currentPassword: password, newPassword }).expect(200);
  await api.post('/auth/login').send({ email: editor.email, password }).expect(403);
  await api.post('/auth/login').send({ email: editor.email, password: newPassword }).expect(200);
});

test('B4: existing mixed-case emails and long bcrypt passwords still work', async () => {
  const email = 'Legacy.User@example.test';
  const legacyPassword = 'a'.repeat(80);
  await User.create({
    fullname: 'Legacy Account', email, password: await bcrypt.hash(legacyPassword, 4), role: 'editor',
  });
  const signedIn = await api.post('/auth/login').send({ email, password: legacyPassword }).expect(200);
  await api.put('/auth/resetpassword').set('Authorization', `Bearer ${signedIn.body.token}`)
    .send({ currentPassword: legacyPassword, newPassword: password }).expect(200);
  await api.post('/auth/login').send({ email, password }).expect(200);
});

test('B5: anonymous browsing supports combined filters and repeated concurrent voting', async () => {
  const [matching, closed] = await Issue.bulkCreate([
    { ...draft },
    { ...draft, status: 'closed' },
    { ...draft, category: 'roads' },
  ]);
  const result = await api.get('/issues').query({ category: 'lighting', status: 'open' }).expect(200);
  expect(result.body.getAll.map((issue) => issue.id)).toEqual([matching.id]);
  await api.get(`/issues/${closed.id}`).expect(200).expect(({ body }) => expect(body.issue.status).toBe('closed'));
  await api.get('/issues/99999').expect(404);
  await api.post('/issues/99999/vote').expect(404);
  const futureVersion = new Date(Date.now() + 60_000);
  await db.query('UPDATE issues SET "updatedAt" = $1 WHERE id = $2', { bind: [futureVersion, matching.id] });
  await api.post(`/issues/${matching.id}/vote`).expect(200).expect(({ body }) => {
    expect(body.issue.votes).toBe(1);
    expect(Date.parse(body.issue.updatedAt)).toBeGreaterThan(futureVersion.getTime());
  });
  await api.post(`/issues/${matching.id}/vote`).expect(200);
  await Promise.all(Array.from({ length: 8 }, () => api.post(`/issues/${matching.id}/vote`).expect(200)));
  await api.get(`/issues/${matching.id}`).expect(200).expect(({ body }) => expect(body.issue.votes).toBe(10));
});

test('B6: server owns creator, status and votes, and only the owner can edit issue fields', async () => {
  const owner = bearer(users[0]);
  const other = bearer(users[1]);
  const administrator = bearer(users[2]);
  const created = await api.post('/issues').set('Authorization', owner).send(draft).expect(201);
  const issue = created.body.newIssue;
  expect(issue).toMatchObject({ isOwner: true, status: 'open', votes: 0 });
  expect(issue).not.toHaveProperty('createdBy');
  await api.post('/issues').set('Authorization', administrator).send(draft).expect(201);
  const endpoint = `/issues/${issue.id}`;

  for (const fields of [{ status: 'closed' }, { votes: 99 }, { createdBy: users[1].id }]) {
    await api.post('/issues').set('Authorization', owner).send({ ...draft, ...fields }).expect(400);
    await api.put(endpoint).set('Authorization', owner).send(fields).expect(400);
  }
  await api.put(endpoint).query({ status: 'closed' }).set('Authorization', owner).send({ title: 'Edited' }).expect(400);
  await api.put(endpoint).set('Authorization', other).send({ title: 'Other edit' }).expect(403);
  await api.put(endpoint).set('Authorization', administrator).send({ title: 'Admin edit' }).expect(403);
  await api.put(endpoint).set('Authorization', owner).send({ title: 'BROKEN LIGHT' }).expect(200)
    .expect(({ body }) => expect(body.foundIssue).toMatchObject({
      title: 'BROKEN LIGHT', description: draft.description, category: draft.category,
    }));
  const changes = { title: 'Edited Light', description: 'The LED is out near Main St.', category: 'Roads' };
  const saved = { ...changes, category: 'roads', status: 'open', votes: 0 };
  await api.put(endpoint).set('Authorization', owner).send(changes).expect(200)
    .expect(({ body }) => expect(body.foundIssue).toMatchObject({ ...saved, isOwner: true }));
  expect((await Issue.findByPk(issue.id)).toJSON()).toMatchObject({ ...saved, createdBy: users[0].id });
  await api.get(endpoint).expect(200)
    .expect(({ body }) => expect(body.issue).toMatchObject(saved));
  await api.get('/issues').query({ category: 'roads' }).expect(200)
    .expect(({ body }) => expect(body.getAll).toEqual([expect.objectContaining(saved)]));
  await api.put(endpoint).set('Authorization', owner).send({ category: null }).expect(200)
    .expect(({ body }) => expect(body.foundIssue).toMatchObject({ ...saved, category: null }));
});

test('B7: moderation is admin-only and user deletion clears ownership without losing issues', async () => {
  const [surviving, ownerDelete, adminDelete] = await Issue.bulkCreate([
    { ...draft, createdBy: users[0].id },
    { ...draft, createdBy: users[0].id },
    { ...draft, createdBy: users[0].id },
  ]);
  const owner = bearer(users[0]);
  const other = bearer(users[1]);
  const administrator = bearer(users[2]);
  const status = `/issues/${surviving.id}/status`;
  const user = `/users/${users[0].id}`;
  await api.patch(status).set('Authorization', owner).send({ status: 'closed' }).expect(403);
  for (const next of ['closed', 'in_progress', 'open']) {
    await api.patch(status).set('Authorization', administrator).send({ status: next })
      .expect(200).expect(({ body }) => expect(body.issue.status).toBe(next));
  }
  await api.delete(`/issues/${ownerDelete.id}`).set('Authorization', other).expect(403);
  await api.delete(`/issues/${ownerDelete.id}`).set('Authorization', owner).expect(200);
  await api.delete(`/issues/${adminDelete.id}`).set('Authorization', administrator).expect(200);
  await api.get(`/issues/${adminDelete.id}`).expect(404);

  await api.delete(user).set('Authorization', owner).expect(403);
  await api.delete(user).set('Authorization', administrator).expect(200);
  await api.delete(user).set('Authorization', administrator).expect(404);
  await api.get(`/issues/${surviving.id}`).expect(200).expect(({ body }) => expect(body.issue).not.toHaveProperty('createdBy'));
  expect((await surviving.reload()).createdBy).toBeNull();
  await api.post('/issues').set('Authorization', owner).send(draft).expect(401);
});

test('unexpected database errors return a single generic JSON response', async () => {
  const failure = jest.spyOn(Issue, 'findAll').mockRejectedValueOnce(new Error('sensitive fixture detail'));
  try {
    const result = await api.get('/issues').expect(500).expect('Content-Type', /json/);
    expect(result.body).toEqual({ message: expect.any(String) });
    expect(result.text).not.toContain('sensitive fixture detail');
  } finally {
    failure.mockRestore();
  }
});

test('session profile returns the current role and rejects unauthorized requests', async () => {
  const endpoint = '/api/auth/me';
  const authorization = bearer(users[0]);
  await api.get(endpoint).expect(401);
  await api.get(endpoint).set('Authorization', bearer(users[0], '-1s')).expect(401);
  await api.get(endpoint).query({ id: users[1].id }).set('Authorization', authorization).expect(400);
  await api.get(endpoint).set('Authorization', authorization)
    .expect('Cache-Control', 'no-store').expect(200, { id: users[0].id, role: 'editor', fullname: editor.fullname });
  await users[0].update({ role: 'viewer' });
  await api.get(endpoint).set('Authorization', authorization)
    .expect(200, { id: users[0].id, role: 'viewer', fullname: editor.fullname });
});

test('A1: admin routes require a valid token and current database admin role', async () => {
  const routes = ['/admin/issues', '/admin/issues/1', '/admin/users'];
  for (const route of routes) {
    await api.get(route).expect(401).expect('WWW-Authenticate', 'Bearer');
    await api.get(route).set('Authorization', bearer(users[0])).expect(403);
  }
  await api.put('/admin/issues/1').send({ title: 'Denied' }).expect(401);
  await api.put('/admin/issues/1').set('Authorization', bearer(users[0])).send({ status: 'closed' }).expect(403);
  const token = bearer(users[2]);
  await api.get('/admin/issues').set('Authorization', token).expect(200).expect('Cache-Control', 'no-store');
  await users[2].update({ role: 'editor' });
  await api.get('/admin/issues').set('Authorization', token).expect(403);
});

test('A2: admin report query supports literal search, combined filters, stable sorting, paging and totals', async () => {
  const [first, second, third] = await Issue.bulkCreate([
    { ...draft, title: '100% lit', createdBy: users[0].id, votes: 3 },
    { ...draft, title: 'Second light', createdBy: users[0].id, votes: 2 },
    { ...draft, title: 'Completed path', category: 'path', status: 'closed', createdBy: users[1].id, votes: 10 },
  ]);
  const token = bearer(users[2]);
  const query = await api.get('/admin/issues').query({
    search: 'editor fixture', status: 'open', category: 'LIGHTING', sort: 'most_voted', page: 2, limit: 1,
  }).set('Authorization', token).expect(200);
  expect(query.body).toMatchObject({
    total: 2, page: 2, limit: 1, totals: { all: 2, open: 2, in_progress: 0, closed: 0 },
    categories: expect.arrayContaining(['lighting', 'path', 'other']),
    issues: [{ id: second.id, reporterName: editor.fullname }],
  });
  const statusScoped = await api.get('/admin/issues?status=open').set('Authorization', token).expect(200);
  expect(statusScoped.body).toMatchObject({ total: 2, totals: { all: 3, open: 2, in_progress: 0, closed: 1 } });
  const literal = await api.get('/admin/issues').query({ search: '%' }).set('Authorization', token).expect(200);
  expect(literal.body.issues.map(issue => issue.id)).toEqual([first.id]);
  const sorted = await api.get('/admin/issues?sort=newest').set('Authorization', token).expect(200);
  expect(sorted.body.issues.map(issue => issue.id)).toEqual([third.id, second.id, first.id]);
  const publicIssue = await api.get(`/issues/${first.id}`).expect(200);
  expect(publicIssue.body.issue).not.toHaveProperty('reporterName');
  for (const queryString of ['sort=random', 'limit=101', 'page=0', 'status=nope', 'search=a&search=b', 'unknown=value']) {
    await api.get(`/admin/issues?${queryString}`).set('Authorization', token).expect(400);
  }
});

test('A2: admins atomically edit reports they do not own and stale or invalid writes cannot partially save', async () => {
  const issue = await Issue.create({ ...draft, createdBy: null, votes: 7 });
  const path = `/admin/issues/${issue.id}`;
  const token = bearer(users[2]);
  const loaded = await api.get(path).set('Authorization', token).expect(200);
  expect(loaded.body.issue.reporterName).toBeNull();
  for (const invalid of [
    { title: 'Invalid combined write', status: 'other' },
    { title: 'a'.repeat(51) }, { description: 'b'.repeat(101) },
    { votes: 100 }, { createdBy: users[2].id }, { role: 'admin' },
    { title: 'Invalid precondition', expectedUpdatedAt: 'yesterday' },
  ]) {
    await api.put(path).set('Authorization', token).send(invalid).expect(400);
  }
  expect((await issue.reload()).title).toBe(draft.title);
  const updated = await api.put(path).set('Authorization', token).send({
    title: 'Fixed light', description: 'The fixture was replaced', category: 'Lighting',
    status: 'closed', expectedUpdatedAt: loaded.body.issue.updatedAt,
  }).expect(200);
  expect(updated.body.issue).toMatchObject({
    title: 'Fixed light', status: 'closed', category: 'lighting', votes: 7, createdBy: null,
  });
  await api.put(path).set('Authorization', token).send({
    title: 'Stale draft', status: 'open', expectedUpdatedAt: loaded.body.issue.updatedAt,
  }).expect(409);
  expect((await issue.reload()).status).toBe('closed');
  expect(issue.title).toBe('Fixed light');
  const competing = await Promise.all(['Repair approved', 'Repair deferred'].map(title =>
    api.put(path).set('Authorization', token).send({ title, expectedUpdatedAt: updated.body.issue.updatedAt }),
  ));
  expect(competing.map(response => response.status).sort()).toEqual([200, 409]);
  const winningIssue = competing.find(response => response.status === 200).body.issue;
  expect((await issue.reload()).title).toBe(winningIssue.title);
  await api.get('/admin/issues/2147483647').set('Authorization', token).expect(404);
  await api.put('/admin/issues/0').set('Authorization', token).send({ status: 'open' }).expect(400);
});

test('A3: admin directory projects safe fields and deleting regular accounts preserves issues and unrelated records', async () => {
  const issue = await Issue.create({ ...draft, createdBy: users[0].id, votes: 9 });
  const unrelated = await Issue.create({ ...draft, createdBy: users[1].id });
  const otherAdmin = await User.create({ ...admin, email: 'other-admin@example.test', password: users[2].password });
  const token = bearer(users[2]);
  const targetToken = bearer(users[0]);
  const directory = await api.get('/admin/users').query({ search: 'editor@example', role: 'editor' })
    .set('Authorization', token).expect(200);
  expect(directory.body).toMatchObject({
    total: 1, page: 1, totals: { all: 1, viewer: 0, editor: 1, admin: 0 },
    users: [{ id: users[0].id, fullname: editor.fullname, email: editor.email, reportCount: 1 }],
  });
  expect(Object.keys(directory.body.users[0]).sort()).toEqual(['createdAt', 'email', 'fullname', 'id', 'reportCount', 'role']);
  await api.get('/admin/users?role=editor&sort=name_desc').set('Authorization', token).expect(200)
    .expect(({ body }) => {
      expect(body.totals).toEqual({ all: 4, viewer: 0, editor: 2, admin: 2 });
      expect(body.users.map(user => user.id)).toEqual([users[1].id, users[0].id]);
    });
  await api.get('/admin/users?role=unknown').set('Authorization', token).expect(400);
  await api.get('/admin/users?limit=500').set('Authorization', token).expect(400);
  await api.delete(`/users/${users[2].id}`).set('Authorization', token).expect(403);
  await api.delete(`/users/${otherAdmin.id}`).set('Authorization', token).expect(403);
  await api.delete(`/users/${users[1].id}`).set('Authorization', targetToken).expect(403);
  await api.delete(`/users/${users[0].id}`).set('Authorization', token).expect(200);
  await api.get('/api/auth/me').set('Authorization', targetToken).expect(401);
  expect(await User.findByPk(users[0].id)).toBeNull();
  expect((await issue.reload()).get()).toMatchObject({ createdBy: null, votes: 9, title: draft.title });
  expect((await unrelated.reload()).createdBy).toBe(users[1].id);
  expect(await User.findByPk(otherAdmin.id)).not.toBeNull();
});

test('P1: paged public and owner queries project only safe issue data and scope status totals', async () => {
  const [ownerOpen, ownerClosed, otherOpen] = await Issue.bulkCreate([
    { ...draft, title: 'Road report 1', category: null, createdBy: users[0].id },
    { ...draft, title: 'Road report 2', category: 'uncategorized', status: 'closed', createdBy: users[0].id },
    { ...draft, title: 'Road report 3', category: null, createdBy: users[1].id },
    { ...draft, title: 'Unrelated title', category: null, createdBy: users[0].id },
  ]);
  const owner = bearer(users[0]);
  const query = { search: 'road report', category: 'uncategorized', status: 'open', page: 2, limit: 1, sort: 'oldest' };
  const page = await api.get('/issues').query(query).expect(200);
  expect(page.body).toMatchObject({
    getAll: [{ id: otherOpen.id }], total: 2, page: 2, limit: 1,
    totals: { all: 3, open: 2, in_progress: 0, closed: 1 },
  });
  expect(page.body.getAll[0]).not.toHaveProperty('createdBy');
  expect(page.body.getAll[0]).not.toHaveProperty('isOwner');
  await api.get('/issues?scope=mine').expect(401);
  await api.get('/issues?scope=mine').set('Authorization', bearer(users[0], '-1s')).expect(401);
  await api.get('/issues').query({ ...query, scope: 'mine', page: 1 }).set('Authorization', owner)
    .expect('Cache-Control', 'private, no-store').expect('Vary', /Authorization/).expect(200)
    .expect(({ body }) => {
      expect(body.getAll).toHaveLength(1);
      expect(body.getAll[0]).toMatchObject({ id: ownerOpen.id, isOwner: true });
      expect(body.totals).toEqual({ all: 2, open: 1, in_progress: 0, closed: 1 });
    });
  const read = await api.get('/issues/' + ownerClosed.id).set('Authorization', bearer(users[1])).expect(200);
  expect(read.body.issue.isOwner).toBe(false);
  expect(read.body.issue).not.toHaveProperty('createdBy');
  const vote = await api.post('/issues/' + ownerOpen.id + '/vote').expect(200);
  expect(vote.body.issue).not.toHaveProperty('createdBy');
  expect(vote.body.issue).not.toHaveProperty('isOwner');
});

test('public and admin lists can reuse a previous grouped summary without requerying counts by status or role', async () => {
  const issue = await Issue.create({ ...draft, createdBy: users[0].id });
  const adminToken = bearer(users[2]);
  const issueQueries = jest.spyOn(Issue, 'findAll');
  const userQueries = jest.spyOn(User, 'findAll');
  const summarizes = queries => queries.mock.calls.some(([options]) =>
    options?.attributes?.some(field => Array.isArray(field) && field[1] === 'count'));
  try {
    for (const [route, query, itemKey, id, modelQueries] of [
      ['/issues', { status: 'open' }, 'getAll', issue.id, issueQueries],
      ['/admin/issues', { status: 'open' }, 'issues', issue.id, issueQueries],
      ['/admin/users', { role: 'admin' }, 'users', users[2].id, userQueries],
    ]) {
      const list = () => api.get(route).query(query).set('Authorization', adminToken);
      modelQueries.mockClear();
      const page = await list().query({ includeTotals: 'false', page: 1 }).expect(200);
      expect(page.body).toMatchObject({ total: 1, [itemKey]: [{ id }] });
      expect(page.body).not.toHaveProperty('totals');
      expect(summarizes(modelQueries)).toBe(false);

      const summary = await list().query({ includeTotals: 'true' }).expect(200);
      expect(summary.body.totals).toBeDefined();
      expect(summarizes(modelQueries)).toBe(true);
      await list().query({ includeTotals: 'yes' }).expect(400);
      await list().query('includeTotals=true&includeTotals=false').expect(400);
    }
  } finally {
    issueQueries.mockRestore();
    userQueries.mockRestore();
  }
});

test('closed issues reject direct votes without changing the count and accept votes after reopening', async () => {
  const issue = await Issue.create({ ...draft, votes: 3 });
  const path = '/issues/' + issue.id;
  const admin = bearer(users[2]);
  for (const status of ['open', 'in_progress']) {
    await api.patch(path + '/status').set('Authorization', admin).send({ status: 'closed' }).expect(200);
    const before = (await issue.reload()).get();
    await Promise.all(Array.from({ length: 3 }, () => api.post(path + '/vote').expect(409, {
      message: 'Voting is closed for resolved issues.',
    })));
    expect((await issue.reload()).get()).toEqual(before);
    await api.patch(path + '/status').set('Authorization', admin).send({ status }).expect(200);
    const vote = await api.post(path + '/vote').expect(200);
    expect(vote.body.issue).toMatchObject({ status, votes: before.votes + 1 });
  }
});

test('P1: activity records only committed changes, survives account deletion and is removed with the issue', async () => {
  const owner = bearer(users[0]);
  const administrator = bearer(users[2]);
  const created = await api.post('/issues').set('Authorization', owner).send(draft).expect(201);
  const id = created.body.newIssue.id;
  const publicPath = '/issues/' + id;
  const adminPath = '/admin/issues/' + id;
  const IssueActivity = require('../src/models/issue_activity_model').IssueActivity;
  await api.put(publicPath).set('Authorization', owner).send({ title: 'Updated title' }).expect(200);
  await api.put(publicPath).set('Authorization', owner).send({ title: 'Updated title' }).expect(200);
  await api.patch(publicPath + '/status').set('Authorization', administrator).send({ status: 'in_progress' }).expect(200);

  const failure = jest.spyOn(IssueActivity, 'bulkCreate').mockRejectedValueOnce(new Error('Activity persistence failed'));
  try {
    await api.put(adminPath).set('Authorization', administrator).send({ title: 'Uncommitted', status: 'closed' }).expect(500);
  } finally {
    failure.mockRestore();
  }
  expect(await Issue.findByPk(id)).toMatchObject({ title: 'Updated title', status: 'in_progress' });
  await api.post(publicPath + '/vote').expect(200);
  await api.put(adminPath).set('Authorization', administrator).send({ title: 'Repaired light', status: 'closed' }).expect(200);
  await api.delete('/users/' + users[0].id).set('Authorization', administrator).expect(200);
  const result = await api.get(publicPath).expect(200);
  expect(result.body.issue).toMatchObject({ title: 'Repaired light', status: 'closed', votes: 1 });
  expect(result.body.activity.map(({ type, fromStatus, toStatus }) => [type, fromStatus, toStatus])).toEqual([
    ['status_changed', 'in_progress', 'closed'],
    ['details_updated', null, null],
    ['status_changed', 'open', 'in_progress'],
    ['details_updated', null, null],
    ['created', null, null],
  ]);
  expect(result.body.activity.at(-1).createdAt).toBe(created.body.newIssue.createdAt);
  for (const event of result.body.activity) {
    expect(Object.keys(event).sort()).toEqual(['createdAt', 'fromStatus', 'id', 'toStatus', 'type']);
  }
  await api.delete(publicPath).set('Authorization', administrator).expect(200);
  expect(await IssueActivity.count({ where: { issueId: id } })).toBe(0);
});

test('P1: category catalogue applies to creations and changed categories while preserving valid legacy edits', async () => {
  const owner = bearer(users[0]);
  const administrator = bearer(users[2]);
  const issue = await Issue.create({ ...draft, createdBy: users[0].id });
  const legacyCategory = '  Legacy category  ';
  await db.query('UPDATE issues SET category = :category WHERE id = :id', {
    replacements: { category: legacyCategory, id: issue.id },
  });
  const publicPath = '/issues/' + issue.id;
  const adminPath = '/admin/issues/' + issue.id;
  const catalogue = await api.get('/issue-categories').expect(200);
  expect(catalogue.body.categories).toEqual(expect.arrayContaining(['other', 'roads', 'traffic signals']));
  expect(catalogue.body.categories).not.toContain(legacyCategory);
  await api.post('/issues').set('Authorization', owner).send({ ...draft, category: legacyCategory }).expect(400);
  await api.post('/issues').set('Authorization', owner).send({ ...draft, category: 'Other' }).expect(201);
  await api.get('/issues').query({ category: legacyCategory }).expect(200).expect(({ body }) => {
    expect(body.categories).toContain(legacyCategory);
    expect(body.getAll.map(row => row.id)).toEqual([issue.id]);
  });
  await api.get('/admin/issues').query({ category: legacyCategory }).set('Authorization', administrator)
    .expect(200).expect(({ body }) => expect(body.issues.map(row => row.id)).toEqual([issue.id]));
  await api.put(publicPath).set('Authorization', owner).send({ title: 'Retained', category: legacyCategory }).expect(200);
  await api.put(adminPath).set('Authorization', administrator).send({ category: legacyCategory, status: 'closed' }).expect(200);
  await api.put(adminPath).set('Authorization', administrator).send({ category: 'invalid new category', status: 'open' }).expect(400);
  expect(await issue.reload()).toMatchObject({ category: legacyCategory, status: 'closed' });
  await api.put(publicPath).set('Authorization', owner).send({ category: null }).expect(200);
});
