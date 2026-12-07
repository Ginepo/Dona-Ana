const result = document.querySelector('#status-result');
const refresh = document.querySelector('#refresh-status');
const statuses = {
  pending: 'Pendiente', preparing: 'En preparación', ready: 'Listo',
  collected: 'Recogido', cancelled: 'Cancelado'
};

async function loadStatus() {
  const token = location.hash.slice(1);
  if (!/^[a-f0-9]{64}$/.test(token)) {
    result.textContent = 'Abre el enlace privado que recibiste al enviar el pedido.';
    refresh.disabled = true;
    return;
  }

  refresh.disabled = true;
  result.textContent = 'Cargando pedido…';
  try {
    const response = await fetch('/api/order-status', {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store'
    });
    const order = await response.json();
    if (!response.ok) throw new Error(order.error);
    result.textContent = `${order.orderNumber} · ${statuses[order.status]} · Recogida: ${order.pickupDate} a las ${order.pickupTime}`;
  } catch (error) {
    result.textContent = error.message || 'No se pudo cargar el pedido.';
  } finally {
    refresh.disabled = false;
  }
}

refresh.addEventListener('click', loadStatus);
loadStatus();
