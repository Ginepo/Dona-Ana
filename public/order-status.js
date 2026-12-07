const message = document.querySelector('#status-message');
const details = document.querySelector('#order-details');
const refresh = document.querySelector('#refresh-status');
const number = document.querySelector('#order-number');
const state = document.querySelector('#order-state');
const pickupDate = document.querySelector('#order-date');
const items = document.querySelector('#order-items');
const total = document.querySelector('#order-total');
const currency = new Intl.NumberFormat('es-US', { style: 'currency', currency: 'USD' });
const pickupTime = document.querySelector('#order-time');

const statuses = {
  pending: 'Pendiente',
  preparing: 'En preparación',
  ready: 'Listo para recoger',
  collected: 'Recogido',
  cancelled: 'Cancelado'
};
const dateFormat = new Intl.DateTimeFormat('es-US', { dateStyle: 'full', timeZone: 'UTC' });
const timeFormat = new Intl.DateTimeFormat('es-US', { timeStyle: 'short', timeZone: 'UTC' });

async function loadStatus() {
  const token = location.hash.slice(1);
  if (!/^[a-f0-9]{64}$/.test(token)) {
    message.textContent = 'Abre el enlace privado que recibiste al enviar tu pedido.';
    refresh.hidden = true;
    return;
  }

  refresh.disabled = true;
  message.hidden = false;
  message.textContent = 'Cargando pedido…';
  try {
    const response = await fetch('/api/order-status', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store'
    });
    if (response.status === 404) {
      details.hidden = true;
      message.textContent = 'No encontramos el pedido. Revisa que hayas abierto el enlace completo.';
      return;
    }
    if (!response.ok) throw new Error('Order status unavailable');
    const order = await response.json();
    const pickup = new Date(`${order.pickupDate}T${order.pickupTime}:00Z`);
    number.textContent = order.orderNumber;
    state.textContent = statuses[order.status] || 'Estado no disponible';
    state.dataset.state = order.status;
    pickupDate.textContent = dateFormat.format(pickup);
    pickupDate.dateTime = `${order.pickupDate}T${order.pickupTime}`;
    pickupTime.textContent = timeFormat.format(pickup);
    items.replaceChildren(...order.items.map((item) => {
      const row = document.createElement('li');
      const text = document.createElement('span');
      const price = document.createElement('strong');
      text.textContent = `${item.quantity} × ${item.name}`;
      if (item.quantity > 1) {
        const unitPrice = document.createElement('small');
        unitPrice.textContent = `${currency.format(item.priceCents / 100)} c/u`;
        text.append(unitPrice);
      }
      price.textContent = currency.format(item.quantity * item.priceCents / 100);
      row.append(text, price);
      return row;
    }));
    total.textContent = currency.format(order.totalCents / 100);
    details.hidden = false;
    message.textContent = 'Estado actualizado.';
    message.hidden = true;
  } catch {
    message.textContent = details.hidden
      ? 'No pudimos cargar tu pedido. Intenta actualizar de nuevo.'
      : 'No pudimos actualizar el estado. Estos son los últimos datos disponibles.';
  } finally {
    refresh.disabled = false;
  }
}

refresh.addEventListener('click', loadStatus);
loadStatus();
