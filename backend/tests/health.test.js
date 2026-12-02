const request = require('supertest');
const app = require('../app');

test('B1: importing the Express app exposes the health route without startup', async () => {
  await request(app).get('/').expect(200, { status: 'ok' });
});
