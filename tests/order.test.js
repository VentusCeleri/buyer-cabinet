import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { esc, glue, money, positions } from '../js/format.js';
import { itemsFor, summarize, validate } from '../js/order.js';
import { compareParts, drawPart, parsePart } from '../js/parts.js';
import { etaColumn, renderOrder } from '../js/render.js';
import { neighbours, PAYMENTS, sectionTarget, STAGES, STATES } from '../js/states.js';

const order = JSON.parse(readFileSync(new URL('../data/order.json', import.meta.url)));
const plain = (text) => text.replace(/\s/g, ' ');

test('суммы строк, итог и счётчики сходятся', () => {
  assert.deepEqual(validate(order), []);
  const s = summarize(order.items);
  assert.equal(s.sum, 13178600);
  assert.equal(s.matched, 9);
  assert.equal(s.total, 10);
});

test('проверка находит ошибку в сумме', () => {
  const broken = structuredClone(order);
  broken.items[0].lineTotalKopecks += 100;
  assert.equal(validate(broken).length, 2);
});

test('до подбора цен нет, после подбора ненайденная позиция не входит в итог', () => {
  assert.equal(summarize(itemsFor(order, 'none')).sum, 0);
  const final = itemsFor(order, 'final');
  assert.equal(final[9].status, 'unavailable');
  assert.equal(summarize(final).sum, order.totalKopecks);
});

test('каждый этап описан полностью и рисуется без пустых значений', () => {
  for (const [key, state] of Object.entries(STATES)) {
    assert.ok(STAGES[state.stage], key);
    assert.ok(PAYMENTS[state.payment], key);
    for (const a of state.actions ?? []) assert.ok(STATES[a.to], key);
    const items = itemsFor(order, state.offer);
    const html = renderOrder(order, state, items, summarize(items));
    assert.doesNotMatch(html, /undefined|null|NaN|\{\w+\}/, key);
    assert.doesNotMatch(plain(html), />0 ₽/, key);
  }
});

test('форматирование', () => {
  assert.equal(plain(money(13178600)), '131 786 ₽');
  assert.equal(plain(money(150)), '1,50 ₽');
  assert.equal(positions(1), '1 позиция');
  assert.equal(positions(9), '9 позиций');
  assert.equal(glue('Тройник DN160/110 45°'), 'Тройник DN160/110\u00a045°');
  assert.equal(glue('Труба Ду110, 3 м'), 'Труба Ду110, 3\u00a0м');
  assert.equal(esc('<b>"'), '&lt;b&gt;&quot;');
});

test('чертёж берёт размеры из названия', () => {
  assert.deepEqual(parsePart('Тройник DN160/110 45°'), { kind: 'tee', diameter: 160, branch: 110, stiffness: null, angle: 45, length: null });
  assert.equal(parsePart('Труба НПВХ SN4 Ду110, 2 м').length, 2);
  assert.equal(parsePart('Труба ПВХ DN110, 3000 мм').length, 3);
  assert.equal(parsePart('Лоток').kind, 'other');
  for (const i of order.items) assert.doesNotMatch(drawPart(i.clientName), /NaN|undefined|Infinity/);
});

test('общее «после оплаты» выносится в заголовок, только если есть у всех сроков', () => {
  const same = etaColumn([{ eta: '2-3 рабочих дня после оплаты' }]);
  assert.equal(same.title, 'Отгрузка после оплаты');
  assert.equal(same.text('2-3 рабочих дня после оплаты'), '2–3 рабочих дня');
  const mixed = etaColumn([{ eta: '2-3 рабочих дня после оплаты' }, { eta: 'в наличии' }]);
  assert.equal(mixed.title, 'Отгрузка');
  assert.equal(mixed.text('в наличии'), 'в наличии');
});

test('если нашли все позиции, экран не говорит о ненайденных', () => {
  const full = structuredClone(order.items).map((i) => ({ ...i, status: 'matched', supplierName: 'x', supplierSku: 'x', unitPriceKopecks: 100, lineTotalKopecks: 100 * i.quantity }));
  for (const key of ['matching', 'approval']) {
    const html = renderOrder(order, STATES[key], full, summarize(full));
    assert.doesNotMatch(html, /У поставщиков|не нашли/i, key);
  }
});

test('дробный угол и длина читаются целиком', () => {
  assert.equal(parsePart('Отвод DN110 87,5°').angle, 87.5);
  assert.equal(parsePart('Отвод DN110 67.5°').angle, 67.5);
  assert.equal(parsePart('Труба Ду110, 1.5 м').length, 1.5);
});

test('во время подбора «ещё ищем» не включает позиции, которых уже не нашли', () => {
  const items = structuredClone(order.items);
  items[0] = { ...items[0], status: 'unavailable' };
  const html = renderOrder(order, STATES.matching, items, summarize(items));
  assert.match(plain(html), /Ещё ищем у поставщиков: Тройник DN160\/110 45°\./);
});

test('неизвестный статус позиции считается ошибкой данных', () => {
  const broken = structuredClone(order);
  broken.items[0].status = 'cancelled';
  assert.ok(validate(broken).some((e) => e.includes('неизвестный статус')));
});

test('сверка размеров: Ду110 и DN110, 3 м и 3000 мм это одно и то же', () => {
  for (const i of order.items.filter((item) => item.status === 'matched')) {
    assert.deepEqual(compareParts(i.clientName, i.supplierName).unconfirmed, [], i.clientName);
  }
  assert.deepEqual(compareParts('Труба SN4 Ду110, 3 м', 'Труба DN110×3,2 SN4, 3000 мм').same, ['DN110', 'SN4', '3 м']);
});

test('сверка размеров показывает то, что поставщик не подтвердил', () => {
  assert.deepEqual(compareParts('Отвод DN110 45°', 'Отвод DN110, 87°'), { same: ['DN110'], unconfirmed: ['45°'] });
  assert.deepEqual(compareParts('Труба DN110 SN4', 'Труба DN110').unconfirmed, ['SN4']);
});

test('«Далее» есть, только пока ход за компанией, «Назад» везде, кроме первого экрана', () => {
  const pairs = Object.entries(STATES).map(([key, state]) => [key, neighbours(state).prev, neighbours(state).next]);
  assert.deepEqual(pairs, [
    ['received', null, 'matching'],
    ['matching', 'received', 'approval'],
    ['approval', 'matching', null],
    ['payment', 'approval', null],
    ['assembling', 'payment', 'shipped'],
    ['shipped', 'assembling', null],
  ]);
});

test('секции трубы открывают свои этапы, с «Ждём оплату» можно перейти к сборке', () => {
  const targets = (key) => STAGES.map((_, i) => sectionTarget(i, STATES[key]));
  assert.deepEqual(targets('received'), [null, 'matching', 'approval', 'payment', 'shipped']);
  assert.deepEqual(targets('payment'), ['received', 'matching', 'approval', 'assembling', 'shipped']);
  assert.deepEqual(targets('assembling'), ['received', 'matching', 'approval', null, 'shipped']);
});
