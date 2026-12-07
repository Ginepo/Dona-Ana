const express = require('express');
const path = require('node:path');
const { getMenu } = require('./controllers/menuController');

const app = express();
const port = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, '../public')));
app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.get('/api/menu', getMenu);
const { postCartQuote } = require('./controllers/cartController');
app.post('/api/cart/quote', express.json(), postCartQuote);
const { getPickupTimes, postOrder, getOrderStatus } = require('./controllers/orderController');
app.get('/api/order-status', getOrderStatus);
app.get('/api/pickup-times', getPickupTimes);
app.post('/api/orders', express.json(), postOrder);

const { rateLimit } = require('express-rate-limit');
const { login, logout, requireOwner } = require('./controllers/ownerAuth');
const limitOwnerLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { error: 'Demasiados intentos. Vuelve a intentar en unos minutos.' }
});

app.post('/api/owner/login', limitOwnerLogin, express.json({ limit: '2kb' }), login);
app.get('/api/owner/session', requireOwner, (req, res) => res.json({ signedIn: true }));
app.post('/api/owner/logout', logout);
const { getPendingOrders, getOwnerOrders, updateOrderStatus } = require('./controllers/ownerOrders');
app.get('/api/owner/orders', requireOwner, getPendingOrders);

app.get('/api/owner/order-history', requireOwner, getOwnerOrders);
app.patch('/api/owner/orders/:id/status', requireOwner, express.json({ limit: '2kb' }), updateOrderStatus);

const { listDishes, saveDish, archiveDish, dishPhoto } = require('./controllers/ownerMenu');
const dishBody = express.json({ limit: '6mb' });

app.get('/api/owner/dishes', requireOwner, listDishes);
app.post('/api/owner/dishes', requireOwner, dishBody, saveDish);
app.put('/api/owner/dishes/:id', requireOwner, dishBody, saveDish);
app.delete('/api/owner/dishes/:id', requireOwner, archiveDish);
app.get('/api/dishes/:id/photo', dishPhoto);

app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'El formato de la solicitud no es válido.' });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: 'La solicitud es demasiado grande.' });
  }
  console.error('Request failed', { method: req.method, code: error.code });
  return res.status(500).json({ error: 'Ocurrió un error. Inténtalo de nuevo.' });
});

if (require.main === module) {
  app.listen(port, () => console.log(`Doña Ana listening on port ${port}`));
}

module.exports = app;
