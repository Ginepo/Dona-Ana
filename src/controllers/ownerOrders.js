const { db } = require('../repositories/menuRepository');

const pendingOrders = db.prepare(`
  SELECT id, customer_name, phone, pickup_date, pickup_time, total_cents
  FROM orders
  WHERE status = 'pending'
  ORDER BY pickup_date, pickup_time, id
`);

const orderItems = db.prepare(`
  SELECT product_name, quantity
  FROM order_items
  WHERE order_id = ?
  ORDER BY product_name
`);

function getPendingOrders(req, res) {
  res.set('Cache-Control', 'no-store');
  res.json(pendingOrders.all().map((order) => ({
    ...order,
    items: orderItems.all(order.id)
  })));
}


const recentOrders = db.prepare(`
  SELECT id, customer_name, phone, pickup_date, pickup_time, total_cents, status
  FROM orders
  ORDER BY pickup_date DESC, pickup_time, id DESC
`);
const currentOrder = db.prepare('SELECT pickup_date, status FROM orders WHERE id = ?');
const saveStatus = db.prepare('UPDATE orders SET status = ? WHERE id = ?');
const restoreStock = db.prepare(`
  UPDATE product_availability
  SET available_units = available_units + (
    SELECT quantity FROM order_items WHERE order_id = ? AND product_id = product_availability.product_id
  )
  WHERE pickup_date = ? AND product_id IN (SELECT product_id FROM order_items WHERE order_id = ?)
`);
const transitions = new Map([
  ['pending', ['preparing', 'cancelled']],
  ['preparing', ['ready', 'cancelled']],
  ['ready', ['collected']]
]);

function getOwnerOrders(req, res) {
  res.set('Cache-Control', 'no-store');
  res.json(recentOrders.all().map((order) => ({ ...order, items: orderItems.all(order.id) })));
}

function updateOrderStatus(req, res) {
  const id = Number(req.params.id);
  const status = req.body?.status;
  if (!Number.isSafeInteger(id) || id < 1 || typeof status !== 'string') {
    return res.status(400).json({ error: 'Pedido o estado inválido.' });
  }

  // Read and update under the same write lock so only one cancellation can restore stock.
  db.exec('BEGIN IMMEDIATE');
  try {
    const order = currentOrder.get(id);
    if (!order || !transitions.get(order.status)?.includes(status)) {
      db.exec('ROLLBACK');
      return res.status(order ? 409 : 404).json({
        error: order ? 'El pedido cambió de estado. Actualiza la lista.' : 'No se encontró el pedido.'
      });
    }

    if (status === 'cancelled') restoreStock.run(id, order.pickup_date, id);
    saveStatus.run(status, id);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return res.json({ status });
}

module.exports = { getPendingOrders, getOwnerOrders, updateOrderStatus };
