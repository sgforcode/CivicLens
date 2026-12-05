const cors = require("cors");
const express = require("express");
const { db } = require("./db");
const authRoutes = require("./src/routes/auth.routes");
const issuesRoutes = require("./src/routes/issues.routes");
const usersRoutes = require("./src/routes/users.routes");
const adminRoutes = require("./src/routes/admin.routes");
const errorHandler = require("./src/middleware/errorhandler");
const { IssueActivity } = require("./src/models/issue_activity_model");

const app = express();
app.disable('x-powered-by');
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:4002',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
}));
app.use(express.json());
app.use(authRoutes, issuesRoutes, usersRoutes, adminRoutes);
app.get('/', (_req, res) => {
  res.json({ status: 'ok' });
});
app.use((_req, res) => {
  res.status(404).json({ message: 'Route not found' });
});
app.use(errorHandler);

async function start() {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';

  try {
    await db.authenticate();
  } catch {
    console.error('Could not connect to PostgreSQL');
    process.exitCode = 1;
    await db.close();
    return;
  }

  try {
    await IssueActivity.findAll({ limit: 0, raw: true });
  } catch (error) {
    const code = error.original?.code;
    if (code === "42P01" || code === "42703") {
      console.error("Issue activity schema is missing or incomplete. Run npm run migrate from backend/ against the configured database.");
    } else {
      console.error("Could not verify the issue activity schema");
    }
    process.exitCode = 1;
    await db.close();
    return;
  }

  const server = app.listen(port, host, () => {
    console.log(`CivicLens API listening on ${host}:${server.address().port}`);
  });
  server.on('error', async () => {
    console.error('Could not start the HTTP server');
    process.exitCode = 1;
    await db.close();
  });
}

if (require.main === module) {
  start().catch(() => {
    console.error("Could not start CivicLens API");
    process.exitCode = 1;
  });
}

module.exports = app;
