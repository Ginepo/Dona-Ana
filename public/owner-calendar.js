function createPickupCalendar(dateInput) {
  const label = document.querySelector('#calendar-month');
  const days = document.querySelector('#calendar-days');
  const monthLabel = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const dateLabel = new Intl.DateTimeFormat('es', { dateStyle: 'full', timeZone: 'UTC' });
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' }).format(new Date());
  let month = new Date(today.slice(0, 7) + '-01T00:00:00Z');
  let counts = new Map();

  function render() {
    label.textContent = monthLabel.format(month);
    days.replaceChildren();
    const year = month.getUTCFullYear();
    const monthNumber = month.getUTCMonth();
    const offset = (month.getUTCDay() + 6) % 7;
    const lastDay = new Date(Date.UTC(year, monthNumber + 1, 0)).getUTCDate();

    for (let index = 0; index < offset; index += 1) {
      days.append(document.createElement('span'));
    }
    for (let day = 1; day <= lastDay; day += 1) {
      const date = new Date(Date.UTC(year, monthNumber, day));
      const key = date.toISOString().slice(0, 10);
      const count = counts.get(key) || 0;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.date = key;
      button.textContent = day;
      button.setAttribute('aria-label', `${dateLabel.format(date)}, ${count} pedido(s)`);
      button.setAttribute('aria-pressed', String(dateInput.value === key));
      if (count) {
        const amount = document.createElement('small');
        amount.textContent = count;
        amount.setAttribute('aria-hidden', 'true');
        button.append(amount);
      }
      days.append(button);
    }
  }

  function moveMonth(amount) {
    month = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + amount, 1));
    render();
  }

  document.querySelector('#calendar-previous').addEventListener('click', () => moveMonth(-1));
  document.querySelector('#calendar-next').addEventListener('click', () => moveMonth(1));
  days.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-date]');
    if (!button) return;
    const { date } = button.dataset;
    dateInput.value = dateInput.value === date ? '' : date;
    dateInput.dispatchEvent(new Event('change'));
    days.querySelector(`[data-date="${date}"]`)?.focus();
  });
  dateInput.addEventListener('change', () => {
    if (dateInput.value) month = new Date(dateInput.value.slice(0, 7) + '-01T00:00:00Z');
  });

  return {
    setOrders(orders) {
      counts = new Map();
      for (const order of orders) {
        if (order.status === 'cancelled') continue;
        counts.set(order.pickup_date, (counts.get(order.pickup_date) || 0) + 1);
      }
      render();
    }
  };
}
