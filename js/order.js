// Чистые функции над данными заявки, без обращения к странице.

// Позиции в том виде, в каком их видит покупатель на выбранном этапе.
export function itemsFor(order, offer) {
  return order.items.map((item) => {
    if (offer === 'none') {
      return { ...item, supplierName: null, supplierSku: null, unitPriceKopecks: null, lineTotalKopecks: null, shippingEta: null, status: 'new' };
    }
    if (offer === 'final' && item.status === 'pending') return { ...item, status: 'unavailable' };
    return item;
  });
}

export function summarize(items) {
  const matched = items.filter((i) => i.status === 'matched');
  const etas = new Map();
  for (const { shippingEta } of matched) {
    if (shippingEta) etas.set(shippingEta, (etas.get(shippingEta) ?? 0) + 1);
  }
  return {
    total: items.length,
    matched: matched.length,
    open: items.filter((i) => i.status !== 'matched'),
    searching: items.filter((i) => i.status === 'pending'),
    sum: matched.reduce((acc, i) => acc + i.lineTotalKopecks, 0),
    etas: [...etas].map(([eta, count]) => ({ eta, count })),
  };
}

// Список расхождений в исходных данных. Пустой список: данные сходятся.
export function validate(order) {
  const errors = [];
  for (const i of order.items) {
    if (!['matched', 'pending', 'unavailable'].includes(i.status)) errors.push(`Позиция ${i.id}: неизвестный статус «${i.status}»`);
    if (i.status === 'matched' && i.quantity * i.unitPriceKopecks !== i.lineTotalKopecks) {
      errors.push(`Позиция ${i.id}: сумма не равна цене, умноженной на количество`);
    }
  }
  const { sum, matched, total } = summarize(order.items);
  if (sum !== order.totalKopecks) errors.push('Итог заявки не равен сумме позиций');
  if (matched !== order.processedCount || total !== order.totalCount) errors.push('Счётчик позиций не совпадает со списком');
  return errors;
}
