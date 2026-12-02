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
  const signup = { fullname: 'New Viewer', email: 'viewer@example.test', password };
  const created = await api.post('/auth/register').send(signup).expect(200);
  expect(created.body.newUser).toMatchObject({ email: signup.email, role: 'viewer' });
  expect(created.body.newUser).not.toHaveProperty('password');
  await api.post('/auth/register').send(signup).expect(409);
  const token = `Bearer ${created.body.token}`;
  await api.post('/issues').set('Authorization', token).send(draft).expect(403);
  await api.post('/auth/login').send({ email: signup.email, password: 'incorrect' }).expect(403);
  expect((await User.findOne({ where: { email: signup.email } })).role).toBe('viewer');
  await api.post('/auth/login').send({ email: signup.email, password })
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
  await api.post(`/issues/${matching.id}/vote`).expect(200);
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
  expect(issue).toMatchObject({ createdBy: users[0].id, status: 'open', votes: 0 });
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
  const changes = { title: 'Edited Light', description: 'The LED is out near Main St.', category: 'Safety' };
  const saved = { ...changes, category: 'safety', status: 'open', votes: 0, createdBy: users[0].id };
  await api.put(endpoint).set('Authorization', owner).send(changes).expect(200)
    .expect(({ body }) => expect(body.foundIssue).toMatchObject(saved));
  expect((await Issue.findByPk(issue.id)).toJSON()).toMatchObject(saved);
  await api.get(endpoint).expect(200)
    .expect(({ body }) => expect(body.issue).toMatchObject(saved));
  await api.get('/issues').query({ category: 'safety' }).expect(200)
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
  await api.get(`/issues/${surviving.id}`).expect(200).expect(({ body }) => expect(body.issue.createdBy).toBeNull());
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
    .expect('Cache-Control', 'no-store').expect(200, { id: users[0].id, role: 'editor' });
  await users[0].update({ role: 'viewer' });
  await api.get(endpoint).set('Authorization', authorization)
    .expect(200, { id: users[0].id, role: 'viewer' });
});
