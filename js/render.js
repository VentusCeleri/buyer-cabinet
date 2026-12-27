import { esc, glue, money, positions, range } from './format.js';
import { compareParts, drawPart } from './parts.js';
import { neighbours, PAYMENTS, sectionTarget, STAGES, STATES } from './states.js';

const DOWNLOAD = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v9m-4-3.5l4 4 4-4M4 16.5h12"/></svg>';

// new: подбор не начат, pending: ищем, unavailable: искали и не нашли
const OPEN_ITEM = {
  new: { strip: 'подбор не начат', title: 'Ещё не подбирали', note: 'Начнём после проверки заявки', price: 'Уточняется', sum: 'Не посчитана', eta: 'Пока нет' },
  pending: { strip: 'ещё ищем', title: 'Подбираем товар', note: 'Цена и срок появятся после подбора', price: 'Уточняется', sum: 'Не посчитана', eta: 'Пока нет' },
  unavailable: { strip: 'не нашли', title: 'Не нашли у поставщиков', note: 'Не входит в заказ и в итог', price: 'Нет', sum: 'Не входит', eta: 'Не отгружаем' },
};

const names = (items) => items.map((i) => glue(i.clientName)).join(', ');

function fill(template, summary) {
  const values = {
    matched: summary.matched,
    total: summary.total,
    positions: positions(summary.matched),
    searching: names(summary.searching),
    missing: names(summary.open),
  };
  return esc(template.replace(/\{(\w+)\}/g, (_, key) => values[key]));
}

function stages(state) {
  return STAGES.map((name, index) => {
    const done = index < state.stage || (index === state.stage && state.mode === 'done');
    const current = index === state.stage && !done;
    const kind = done ? 'done' : current ? state.mode : 'later';
    const note = { done: 'Готово', work: 'Сейчас', action: 'Ждём вас', later: 'Впереди' }[kind];
    const label = current && state.stageNote ? state.stageNote : note;
    const content = `<span class="stage__pipe" aria-hidden="true"></span>
      <span class="stage__name">${name}</span><span class="stage__note">${label}</span>`;
    const target = sectionTarget(index, state);
    return `<li class="stage stage--${kind}"${index === state.stage ? ' aria-current="step"' : ''}>${target
      ? `<button class="stage__in" type="button" data-state="${target}">${content}</button>`
      : `<div class="stage__in">${content}</div>`}</li>`;
  }).join('');
}

// Листает прототип, поэтому кнопки чёрные, как полоса сверху. Если кнопки нет, её место
// остаётся пустым: иначе «Назад» встала бы под курсор, которым только что жали «Далее».
function pager(state) {
  const { prev, next } = neighbours(state);
  const button = (nav, key, text) => (key
    ? `<button type="button" data-nav="${nav}" data-state="${key}" aria-label="${text}: ${STATES[key].tab}">${text}</button>`
    : '<span></span>');
  return `<div class="pager" role="group" aria-label="Листать прототип">${button('prev', prev, 'Назад')}${button('next', next, 'Далее')}</div>`;
}

// Все позиции заявки одним взглядом: сплошной контур у найденных, пунктир у остальных.
function partsStrip(items) {
  return `<ul class="parts" aria-label="Позиции заявки">${items.map((i) =>
    `<li><a class="parts__item parts__item--${i.status}" href="#item-${i.id}" aria-label="Позиция ${i.id}: ${esc(i.clientName)}, ${OPEN_ITEM[i.status]?.strip ?? 'подобрано'}">${drawPart(i.clientName)}<span>${i.id}</span></a></li>`).join('')}</ul>`;
}

function invoiceButton(invoice, primary, wide) {
  return `<a class="btn${wide ? ' btn--wide' : ''}${primary ? ' btn--primary' : ''}" href="${esc(invoice.url)}" download="${esc(invoice.filename)}">${DOWNLOAD}Скачать счёт, PDF</a>`;
}

function statusPanel(order, state, items, summary) {
  // Во время подбора важно, ищем ли ещё что-то, после него: всё ли нашли.
  const full = (state.offer === 'partial' ? summary.searching : summary.open).length === 0;
  const pay = state.payment === 'due' ? invoiceButton(order.invoice, true, false) : '';
  const actions = pay + (state.actions ?? []).map((a) =>
    `<button class="btn${a.primary ? ' btn--primary' : ''}" type="button" data-state="${a.to}">${fill(a.label, summary)}</button>`).join('');
  return `<section class="status status--${state.mode}" aria-labelledby="status-title">
    <h2 id="status-title" tabindex="-1">${state.title}</h2>
    <p class="status__text">${fill((full && state.textFull) || state.text, summary)}</p>
    <dl class="status__facts">
      <div class="status__you"><dt>От вас</dt><dd>${(full && state.youFull) || state.you}</dd></div>
      <div><dt>Дальше</dt><dd>${state.next}</dd></div>
    </dl>
    ${actions ? `<div class="status__actions">${actions}</div>` : ''}
    ${partsStrip(items)}
  </section>`;
}

function totalNote(state, summary) {
  if (state.offer === 'none') return 'Посчитаем, когда подберём товары.';
  const list = (items) => items.map((i) => `${esc(glue(i.clientName))}, ${i.quantity}&nbsp;${esc(i.unit)}`).join('; ');
  if (summary.open.length === 0) return 'Все позиции заявки оценены.';
  return state.offer === 'partial' && summary.searching.length > 0
    ? `Итог может вырасти: ещё не оценили ${list(summary.searching)}`
    : `Не нашли и не посчитали: ${list(summary.open)}`;
}

function moneyPanel(order, state, summary) {
  const pay = PAYMENTS[state.payment];
  const priced = state.offer !== 'none';
  const label = priced ? `Итог за ${summary.matched} из ${summary.total} позиций` : 'Итог заявки';
  const invoice = order.invoice;
  return `<section class="money" aria-label="Итог и оплата">
    <p class="money__label">${label}</p>
    <p class="money__sum${priced ? '' : ' money__sum--empty'}">${priced ? money(summary.sum) : 'Пока не посчитан'}</p>
    <p class="money__note">${totalNote(state, summary)}</p>
    <div class="pay pay--${pay.tone}">
      <p class="pay__label"><span>Оплата</span><strong>${pay.label}</strong></p>
      <p class="pay__note">${pay.note}</p>
      ${state.payment === 'due' ? `<p class="pay__payer">Плательщик: ${esc(order.payer.name)}, ИНН&nbsp;${esc(order.payer.inn)}. Проверьте перед оплатой.</p>` : ''}
    </div>
    ${priced ? `${state.payment === 'due' ? '' : invoiceButton(invoice, false, true)}
    <p class="money__invoice">Счёт № ${esc(invoice.number)}. Учебный, оплачивать его нельзя.</p>` : ''}
  </section>`;
}

// Покупатель проверяет замену, поэтому показываем, какие его размеры подтверждены.
function specs(item) {
  const { same, unconfirmed } = compareParts(item.clientName, item.supplierName);
  return (same.length ? `<small class="specs">Совпадает: ${esc(glue(same.join(', ')))}</small>` : '')
    + (unconfirmed.length ? `<small class="specs specs--check">Не подтверждено: ${esc(glue(unconfirmed.join(', ')))}</small>` : '');
}

function itemRow(item, eta) {
  const open = OPEN_ITEM[item.status];
  const cell = (cls, label, html) => `<td role="cell" class="${cls}"><span class="cell-label">${label}</span>${html}</td>`;
  const offer = open
    ? `<strong class="open-title">${open.title}</strong><small>${open.note}</small>`
    : `<strong>${esc(glue(item.supplierName))}</strong>${specs(item)}<small>Артикул ${esc(item.supplierSku)}</small>`;
  const muted = (text) => `<span class="muted">${text}</span>`;
  return `<tr role="row" id="item-${item.id}" class="item item--${item.status}">
    <td role="cell" class="c-num"><span class="c-num__in">${item.id}${drawPart(item.clientName)}</span></td>
    ${cell('c-asked', 'Вы запросили', `<span>${esc(glue(item.clientName))}</span>`)}
    ${cell('c-offer', 'Предлагаем', offer)}
    ${cell('c-qty', 'Количество', `${item.quantity}&nbsp;${esc(item.unit)}`)}
    ${cell('c-price', 'Цена', open ? muted(open.price) : money(item.unitPriceKopecks))}
    ${cell('c-sum', 'Сумма', open ? muted(open.sum) : `<strong>${money(item.lineTotalKopecks)}</strong>`)}
    ${cell('c-eta', eta.title, open ? muted(open.eta) : esc(eta.text(item.shippingEta)))}
  </tr>`;
}

// «После оплаты» есть в каждом сроке, поэтому пишем это один раз в заголовке столбца.
const AFTER_PAYMENT = ' после оплаты';
export function etaColumn(etas) {
  const shared = etas.length > 0 && etas.every(({ eta }) => eta.endsWith(AFTER_PAYMENT));
  return {
    title: shared ? `Отгрузка${AFTER_PAYMENT}` : 'Отгрузка',
    text: (eta) => (eta ? range(shared ? eta.slice(0, -AFTER_PAYMENT.length) : eta) : 'Уточняется'),
  };
}

function itemsPanel(items, state, summary) {
  const eta = etaColumn(summary.etas);
  const etas = summary.etas.map((e) => `${positions(e.count)} за ${esc(eta.text(e.eta))}`).join(', ');
  const showEta = etas && state.mode !== 'done';
  const heads = [['c-num', '№'], ['c-asked', 'Вы запросили'], ['c-offer', 'Предлагаем'], ['c-qty', 'Кол-во'], ['c-price', 'Цена'], ['c-sum', 'Сумма'], ['c-eta', eta.title]];
  return `<section class="items" aria-labelledby="items-title">
    <div class="items__head"><h2 id="items-title">Товары по заявке</h2>
      ${showEta ? `<p>${eta.title}: ${etas}.</p>` : ''}</div>
    <table role="table" aria-labelledby="items-title">
      <thead role="rowgroup"><tr role="row">${heads.map(([c, t]) => `<th role="columnheader" scope="col" class="${c}">${t}</th>`).join('')}</tr></thead>
      <tbody role="rowgroup">${items.map((i) => itemRow(i, eta)).join('')}</tbody>
    </table>
    ${state.offer === 'none' ? '' : `<p class="items__total"><span>Итог за ${summary.matched} из ${summary.total} позиций</span><strong>${money(summary.sum)}</strong></p>`}
  </section>`;
}

function payerPanel({ payer }) {
  const rows = [['Плательщик', payer.name], ['ИНН', payer.inn], ['КПП', payer.kpp], ['Адрес', payer.address], ['Почта', payer.email]];
  return `<section class="payer" aria-labelledby="payer-title">
    <h2 id="payer-title">Реквизиты покупателя</h2>
    <dl>${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    <p class="muted">${esc(payer.note)}</p>
  </section>`;
}

export function renderOrder(order, state, items, summary) {
  return `<header class="head"><div><h1>Заявка №&nbsp;${esc(order.number)}</h1><p>${esc(order.payer.name)}, ${positions(summary.total)}</p></div>${pager(state)}</header>
  <ol class="stages" aria-label="Этапы обработки заявки">${stages(state)}</ol>
  <div class="top">${statusPanel(order, state, items, summary)}${moneyPanel(order, state, summary)}</div>
  ${itemsPanel(items, state, summary)}
  ${payerPanel(order)}`;
}

export function renderError(mismatch) {
  const [title, text] = mismatch
    ? ['Заявка пока недоступна', 'В данных заявки нашлось расхождение, поэтому сумму не показываем.']
    : ['Не получилось загрузить заявку', 'Проверьте интернет и попробуйте ещё раз.'];
  return `<section class="status status--action"><h1>${title}</h1>
    <p class="status__text">${text}</p>
    <div class="status__actions"><button class="btn btn--primary" type="button" data-retry>Загрузить снова</button></div></section>`;
}
