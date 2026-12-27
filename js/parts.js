// Размеры из названия товара: по ним рисуем чертёж и сверяем заявку с предложением.
// «Отвод DN110 45°» рисуется с углом 45°, труба DN160 толще трубы DN110,
// труба 3 м длиннее трубы 2 м. Незнакомый товар рисуется простым контуром.

const KINDS = [['труба', 'pipe'], ['отвод', 'bend'], ['тройник', 'tee'], ['муфта', 'coupling'], ['заглушка', 'cap'], ['клапан', 'valve']];

export function parsePart(name) {
  const text = name.toLowerCase();
  const number = (re) => { const m = text.match(re); return m ? Number(m[1].replace(',', '.')) : null; };
  const millimetres = number(/(\d+(?:[.,]\d+)?)\s?мм(?![а-я])/);
  return {
    kind: KINDS.find(([word]) => text.startsWith(word))?.[1] ?? 'other',
    diameter: number(/(?:dn|ду)\s?(\d+)/),
    branch: number(/(?:dn|ду)\s?\d+\/(\d+)/),
    stiffness: number(/sn\s?(\d+)/),
    angle: number(/(\d+(?:[.,]\d+)?)\s?°/),
    length: millimetres ? millimetres / 1000 : number(/(\d+(?:[.,]\d+)?)\s?м(?![а-я])/),
  };
}

const SPECS = {
  diameter: (v) => `DN${v}`,
  branch: (v) => `ответвление DN${v}`,
  stiffness: (v) => `SN${v}`,
  angle: (v) => `${v}°`,
  length: (v) => `${v} м`,
};

// Сверяет размеры, которые указал покупатель, с названием товара поставщика.
// «Ду110» и «DN110», «3 м» и «3000 мм» считаются одинаковыми.
export function compareParts(asked, offered) {
  const [want, got] = [parsePart(asked), parsePart(offered)];
  const given = Object.keys(SPECS).filter((key) => want[key] !== null);
  const list = (keys) => keys.map((key) => SPECS[key](String(want[key]).replace('.', ',')));
  return {
    same: list(given.filter((key) => want[key] === got[key])),
    unconfirmed: list(given.filter((key) => want[key] !== got[key])),
  };
}

const thickness = (diameter) => Math.min(22, Math.max(8, diameter * 0.12));
const dot = (n) => Number(n.toFixed(1));
const polygon = (points) => `M${points.map(([x, y]) => `${dot(x)} ${dot(y)}`).join('L')}Z`;
const box = (x, y, w, h) => polygon([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);

// Раструб: короткое расширение трубы на конце. Направление задаёт угол оси.
function socket(x, y, angle, half, size = 7) {
  const [c, s] = [Math.cos(angle), -Math.sin(angle)];
  const h = half + 2.5;
  return polygon([[x + s * h, y - c * h], [x + c * size + s * h, y + s * size - c * h], [x + c * size - s * h, y + s * size + c * h], [x - s * h, y + c * h]]);
}

const DRAW = {
  pipe({ diameter, length }) {
    const half = thickness(diameter) / 2;
    const size = Math.min(58, 14 + (length ?? 2) * 14);
    const left = 36 - size / 2;
    return [box(left + 4, 28 - half, size - 4, half * 2), box(left, 28 - half - 2.5, 8, half * 2 + 5)];
  },
  bend({ diameter, angle }) {
    const half = thickness(diameter) / 2;
    const a = (angle * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [arm, r] = [22, 10];
    const [x, y] = [36 - (arm * (c - 1)) / 2, 28 + (arm * s) / 2];
    const miter = [(-s / (1 + c)) * half, -half];
    const side = (k) => ({
      start: [x - arm, y - half * k], in: [x - r, y - half * k], corner: [x + miter[0] * k, y + miter[1] * k],
      out: [x + c * r - s * half * k, y - s * r - c * half * k], end: [x + c * arm - s * half * k, y - s * arm - c * half * k],
    });
    const [u, d] = [side(1), side(-1)];
    const p = ([px, py]) => `${dot(px)} ${dot(py)}`;
    return [
      `M${p(u.start)}L${p(u.in)}Q${p(u.corner)} ${p(u.out)}L${p(u.end)}L${p(d.end)}L${p(d.out)}Q${p(d.corner)} ${p(d.in)}L${p(d.start)}Z`,
      socket(x - arm, y, 0, half),
    ];
  },
  tee({ diameter, branch, angle }) {
    const half = thickness(diameter) / 2;
    const b = thickness(branch) / 2;
    const a = (angle * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [x, y, arm] = [30, 37, 34];
    const top = y - half;
    const root = (k) => x + (half * c) / s + (k * b) / s;
    const tip = (k) => [x + c * arm + k * b * s, y - s * arm + k * b * c];
    return [
      polygon([[8, top], [root(-1), top], tip(-1), tip(1), [root(1), top], [64, top], [64, y + half], [8, y + half]]),
      socket(8, y, 0, half),
      socket(x + c * (arm - 6), y - s * (arm - 6), a, b),
    ];
  },
  coupling({ diameter }) {
    const half = thickness(diameter) / 2 + 2.5;
    return [box(22, 28 - half, 28, half * 2), box(34, 28 - half - 2, 4, half * 2 + 4)];
  },
  cap({ diameter }) {
    const half = thickness(diameter) / 2;
    return [box(28, 28 - half, 14, half * 2), box(41, 28 - half - 3, 5, half * 2 + 6)];
  },
  valve({ diameter }) {
    const half = thickness(diameter) / 2;
    const top = 32 - half;
    return [
      polygon([[10, top], [24, top], [28, top - 9], [46, top - 9], [50, top], [62, top], [62, 32 + half], [10, 32 + half]]),
      socket(10, 32, 0, half),
      `M30 ${dot(top - 4)}L42 ${dot(32 + half - 2)}`,
    ];
  },
  other: () => [box(20, 14, 32, 28)],
};

export function drawPart(name) {
  const size = parsePart(name);
  const diameter = size.diameter ?? 110;
  const part = { ...size, diameter, branch: size.branch ?? diameter, angle: size.angle ?? 90 };
  return `<svg class="part" viewBox="0 0 72 56" aria-hidden="true">${DRAW[part.kind](part).map((d) => `<path d="${d}"/>`).join('')}</svg>`;
}
