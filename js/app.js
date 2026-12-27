import { itemsFor, summarize, validate } from './order.js';
import { renderError, renderOrder } from './render.js';
import { DEFAULT_STATE, STATES } from './states.js';

const app = document.querySelector('#app');
const demo = document.querySelector('#demo');
const announce = document.querySelector('#announce');
let order = null;
let shownKey = null;

// Этап хранится в адресе (?state=payment): ссылку можно отправить, «Назад» работает.
function currentKey() {
  const key = new URLSearchParams(location.search).get('state');
  return Object.hasOwn(STATES, key ?? '') ? key : DEFAULT_STATE;
}

function show() {
  if (!order) return;
  const key = currentKey();
  if (key === shownKey) return; // переход к позиции по #item-… этап не меняет
  const state = STATES[key];
  const items = itemsFor(order, state.offer);
  app.innerHTML = renderOrder(order, state, items, summarize(items));
  shownKey = key;
  for (const button of demo.children) button.setAttribute('aria-pressed', String(button.dataset.state === key));
}

function go(key) {
  if (!order || key === currentKey()) return;
  const url = new URL(location.href);
  url.searchParams.set('state', key);
  url.hash = '';
  history.pushState(null, '', url);
  show();
  announce.textContent = `Статус заявки: ${STATES[key].title}`;
}

async function load() {
  let mismatch = false;
  try {
    const response = await fetch('data/order.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const errors = validate(data);
    mismatch = errors.length > 0;
    if (mismatch) throw new Error(errors.join('. '));
    order = data;
    show();
    // Строки появились после загрузки, поэтому переход к #item-… повторяем сами.
    if (location.hash) location.replace(location.hash);
  } catch (error) {
    console.error(error);
    order = null;
    shownKey = null;
    app.innerHTML = renderError(mismatch);
  }
}

demo.innerHTML = Object.entries(STATES)
  .map(([key, { tab }]) => `<button type="button" data-state="${key}" aria-pressed="false">${tab}</button>`).join('');

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-state], [data-retry]');
  if (!target) return;
  if ('retry' in target.dataset) { load(); return; }
  const fromPage = app.contains(target);
  const { nav, state } = target.dataset;
  go(state);
  // Страница рисуется заново, нажатая кнопка исчезает. При листании возвращаем фокус
  // на такую же кнопку, а если её больше нет, то на новый статус.
  if (fromPage) (document.querySelector(`[data-nav="${nav}"]`) ?? document.querySelector('#status-title'))?.focus();
});
window.addEventListener('popstate', show);

load();
