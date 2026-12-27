// Деньги храним в копейках целыми числами, в рубли переводим только при выводе.
export function money(kopecks) {
  const digits = kopecks % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(kopecks / 100);
}

// plural(9, 'позиция', 'позиции', 'позиций') → 'позиций'
export function plural(n, one, few, many) {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}

export const positions = (n) => `${n} ${plural(n, 'позиция', 'позиции', 'позиций')}`;

export const range = (text) => text.replace(/(\d)-(\d)/g, '$1–$2');

// Неразрывный пробел, чтобы «45°» и «3 м» не отрывались при переносе строки.
export const glue = (text) => text.replace(/ (?=\d+(?:[.,]\d+)?°)|(?<=\d) (?=(?:мм|м|шт)(?![а-я]))/g, '\u00a0');

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);
