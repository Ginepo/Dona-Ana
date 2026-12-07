const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { randomUUID } = require('node:crypto');

const directory = mkdtempSync(join(tmpdir(), 'dona-ana-test-'));
const password = 'integration-test-owner-only';
Object.assign(process.env, {
  DATA_DIR: directory,
  OWNER_PASSWORD: password,
  DAILY_ORDER_LIMIT: '1'
});

const app = require('../src/server');
const { db } = require('../src/repositories/menuRepository');
let server;
let base;

beforeAll(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', resolve);
    server.once('error', reject);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  db.close();
  rmSync(directory, { recursive: true, force: true });
});

async function request(path, options = {}) {
  const response = await fetch(base + path, options);
  return { code: response.status, data: await response.json(), headers: response.headers };
}

function send(path, method, body, headers = {}) {
  return request(path, {
    method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
}

test('orders are private, obey capacity, and cancel without charging inventory twice', async () => {
  const menu = (await request('/api/menu')).data;
  const product = menu.products.find((item) => item.id === 1);
  const body = {
    requestId: randomUUID(),
    name: 'Demo Customer',
    phone: '570-555-0100',
    pickupDate: menu.pickupDate,
    pickupTime: '12:00',
    items: [{ productId: product.id, quantity: 1, priceCents: product.price_cents }]
  };

  expect((await send('/api/orders', 'POST', { ...body, phone: '123' })).code).toBe(400);
  expect((await request('/api/owner/order-history')).code).toBe(401);
  const created = await send('/api/orders', 'POST', body);
  expect(created.code).toBe(201);
  expect(await send('/api/orders', 'POST', body)).toMatchObject({ code: 200, data: created.data });
  expect((await send('/api/orders', 'POST', { ...body, requestId: randomUUID() })).code).toBe(409);

  const authorization = { Authorization: `Bearer ${created.data.statusToken}` };
  const status = await request('/api/order-status', { headers: authorization });
  expect(status).toMatchObject({ code: 200, data: { status: 'pending', orderNumber: created.data.orderNumber } });
  expect(status.data.items).toEqual([{ name: product.name, quantity: 1, priceCents: product.price_cents }]);
  expect(status.data.totalCents).toBe(product.price_cents);
  expect(status.data).not.toHaveProperty('phone');
  expect((await request('/api/order-status')).code).toBe(404);

  const login = await send('/api/owner/login', 'POST', { password });
  expect(login.code).toBe(200);
  const cookie = { Cookie: login.headers.get('set-cookie').split(';')[0] };
  const orders = await request('/api/owner/order-history', { headers: cookie });
  expect(orders.data).toHaveLength(1);
  expect(orders.data[0].items[0]).toMatchObject({ quantity: 1 });
  const url = `/api/owner/orders/${orders.data[0].id}/status`;
  expect((await send(url, 'PATCH', { status: 'cancelled' })).code).toBe(401);
  expect((await send(url, 'PATCH', { status: 'ready' }, cookie)).code).toBe(409);
  expect((await send(url, 'PATCH', { status: 'preparing' }, cookie)).code).toBe(200);
  expect((await send(url, 'PATCH', { status: 'cancelled' }, cookie)).code).toBe(200);
  expect((await send(url, 'PATCH', { status: 'cancelled' }, cookie)).code).toBe(409);
  expect((await request('/api/order-status', { headers: authorization })).data.status).toBe('cancelled');

  const updatedMenu = (await request('/api/menu')).data;
  expect(updatedMenu.products.find((item) => item.id === 1).available_units).toBe(product.available_units);
  expect((await send('/api/orders', 'POST', { ...body, requestId: randomUUID() })).code).toBe(201);
  await request('/api/owner/logout', { method: 'POST', headers: cookie });
  expect((await request('/api/owner/order-history', { headers: cookie })).code).toBe(401);
});

test('health and malformed JSON return consistent API responses', async () => {
  expect(await request('/health')).toMatchObject({ code: 200, data: { status: 'ok' } });
  const response = await request('/api/orders', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{'
  });
  expect(response).toMatchObject({ code: 400, data: { error: 'El formato de la solicitud no es válido.' } });
});
