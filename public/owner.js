const loginForm = document.querySelector('#login');
const dashboard = document.querySelector('#dashboard');
const ownerStatus = document.querySelector('#owner-status');
const ordersList = document.querySelector('#pending-orders');
const search = document.querySelector('#order-search');
const pickupDate = document.querySelector('#order-date');
const summary = document.querySelector('#prep-summary');
const statuses = {
  pending: 'Pendiente', preparing: 'En preparación', ready: 'Listo',
  collected: 'Recogido', cancelled: 'Cancelado'
};
const nextStatuses = {
  pending: ['preparing', 'cancelled'], preparing: ['ready', 'cancelled'], ready: ['collected']
};
let orders = [];
const calendar = createPickupCalendar(pickupDate);
const logoutButton = document.querySelector('#logout');
const dollars = new Intl.NumberFormat('es-US', { style: 'currency', currency: 'USD' });

function showSignedOut(message = '') {
  orders = [];
  ordersList.replaceChildren();
  summary.textContent = '';
  dashboard.hidden = true;
  ownerMenuEditor.clear();
  loginForm.hidden = false;
  ownerStatus.textContent = message;
}

async function loadOrders() {
  const response = await fetch('/api/owner/order-history', { cache: 'no-store' });
  if (response.status === 401) {
    showSignedOut('Inicia sesión para ver los pedidos.');
    return;
  }
  if (!response.ok) throw new Error('No se pudieron cargar los pedidos.');

  orders = await response.json();
  loginForm.hidden = true;
  dashboard.hidden = false;
  ownerMenuEditor.refresh();
  ownerStatus.textContent = '';
  renderOrders();
}

function renderOrders() {
  calendar.setOrders(orders);
  const query = search.value.trim().toLowerCase();
  const digits = query.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  const datedOrders = orders.filter((order) => !pickupDate.value || order.pickup_date === pickupDate.value);
  const matches = datedOrders.filter((order) => order.customer_name.toLowerCase().includes(query) ||
    `da-${order.id}`.includes(query) || (/^[+\d().\s-]+$/.test(query) && digits && order.phone.includes(digits)));
  const totals = new Map();
  for (const order of datedOrders) {
    if (!pickupDate.value || !['pending', 'preparing'].includes(order.status)) continue;
    for (const item of order.items) {
      totals.set(item.product_name, (totals.get(item.product_name) || 0) + item.quantity);
    }
  }
  summary.textContent = pickupDate.value
    ? `Por preparar: ${[...totals].map(([name, quantity]) => `${quantity} × ${name}`).join(', ') || 'ningún plato'}`
    : 'Selecciona una fecha para ver los totales de preparación.';
  ordersList.replaceChildren();

  if (matches.length === 0) {
    ordersList.textContent = 'No hay pedidos que coincidan.';
    return;
  }

  for (const order of matches) {
    const card = document.createElement('article');
    const title = document.createElement('h3');
    const customer = document.createElement('p');
    const pickup = document.createElement('p');
    const items = document.createElement('p');

    title.textContent = `Pedido DA-${order.id} · ${dollars.format(order.total_cents / 100)}`;
    customer.textContent = `${order.customer_name} · ${order.phone}`;
    pickup.textContent = `Recogida: ${order.pickup_date} a las ${order.pickup_time}`;
    items.textContent = order.items.map((item) => `${item.quantity} × ${item.product_name}`).join(', ');
    const status = document.createElement('p');
    status.textContent = statuses[order.status] || order.status;
    card.append(title, customer, pickup, items, status);
    for (const next of nextStatuses[order.status] || []) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = next === 'cancelled' ? 'Cancelar pedido' : `Marcar como ${statuses[next].toLowerCase()}`;
      button.addEventListener('click', () => changeStatus(order.id, next, card));
      card.append(button);
    }
    ordersList.append(card);
  }
}

async function changeStatus(id, status, card) {
  if (status === 'cancelled' && !window.confirm(`¿Cancelar el pedido DA-${id}?`)) return;
  const buttons = card.querySelectorAll('button');
  buttons.forEach((button) => { button.disabled = true; });
  try {
    const response = await fetch(`/api/owner/orders/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (response.status === 401) return showSignedOut('Inicia sesión para actualizar pedidos.');
    if (response.status === 409) {
      await loadOrders();
      throw new Error('El pedido cambió de estado. Revisa la lista actualizada.');
    }
    if (!response.ok) throw new Error('No se pudo actualizar el pedido.');
    await loadOrders();
  } catch (error) {
    ownerStatus.textContent = error.message;
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

search.addEventListener('input', renderOrders);
pickupDate.addEventListener('change', renderOrders);

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = loginForm.querySelector('button');
  button.disabled = true;

  try {
    const response = await fetch('/api/owner/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: loginForm.elements.password.value })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'No se pudo iniciar sesión.');
    await loadOrders();
  } catch (error) {
    ownerStatus.textContent = error.message;
  } finally {
    loginForm.reset();
    button.disabled = false;
  }
});

logoutButton.addEventListener('click', async () => {
  logoutButton.disabled = true;
  try {
    const response = await fetch('/api/owner/logout', { method: 'POST' });
    if (!response.ok) throw new Error('No se pudo cerrar la sesión. Intenta de nuevo.');
    showSignedOut('Sesión cerrada.');
  } catch (error) {
    ownerStatus.textContent = error.message;
  } finally {
    logoutButton.disabled = false;
  }
});

loadOrders().catch(() => showSignedOut('No se pudo conectar al panel. Intenta de nuevo.'));

