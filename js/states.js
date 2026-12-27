// Обработка заявки и оплата описаны отдельно: заявка может быть согласована,
// но не оплачена, и покупатель должен видеть это как два разных факта.

export const STAGES = ['Заявка принята', 'Подбор товаров', 'Ваше согласование', 'Сборка заказа', 'Отгрузка'];

// stage: номер текущего этапа в STAGES
// mode:  work (работает компания) | action (ждём покупателя) | done (завершено)
// stageNote: подпись текущего этапа, если «Сейчас» или «Ждём вас» неточны
// you: что требуется от покупателя
// textFull, youFull: варианты текста, когда искать больше нечего
// offer: none (цен нет) | partial (данные как в заявке) | final (подбор закончен)
export const STATES = {
  received: {
    tab: 'Принята',
    stage: 0, mode: 'work', offer: 'none', payment: 'none',
    title: 'Заявка принята',
    text: 'Мы получили ваш список. Менеджер проверит позиции и начнёт искать товары у поставщиков.',
    next: 'Здесь появятся предложенные товары, цены и сроки отгрузки.',
    you: 'Пока ничего не нужно.',
  },
  matching: {
    tab: 'Подбор',
    stage: 1, mode: 'work', offer: 'partial', payment: 'preliminary',
    title: 'Подбираем товары',
    text: 'Готово {matched} из {total} позиций. Ещё ищем у поставщиков: {searching}.',
    textFull: 'Ответ есть по каждой позиции, проверяем цены и сроки.',
    next: 'Закончим подбор и попросим вас проверить предложение.',
    you: 'Пока ничего не нужно, платить тоже рано.',
  },
  approval: {
    tab: 'Согласование',
    stage: 2, mode: 'action', offer: 'final', payment: 'preliminary',
    title: 'Проверьте предложение',
    text: 'Нашли {matched} из {total} позиций. Не нашли у поставщиков: {missing}. Этого не будет в заказе и в итоге.',
    textFull: 'Нашли все позиции заявки.',
    next: 'После согласования счёт можно будет оплатить.',
    you: 'Проверьте товары, цены и сроки. Если заказ нужен только целиком, верните его в подбор.',
    youFull: 'Проверьте товары, цены и сроки.',
    actions: [
      { label: 'Согласовать {positions}', to: 'payment', primary: true },
      { label: 'Вернуть в подбор', to: 'matching' },
    ],
  },
  payment: {
    tab: 'Ждём оплату',
    stage: 3, mode: 'action', offer: 'final', payment: 'due',
    stageNote: 'Ждём оплату',
    title: 'Оплатите счёт',
    text: 'Вы согласовали предложение, состав заказа больше не изменится.',
    next: 'Начнём сборку, как только поступит оплата. С этого дня считаются сроки отгрузки.',
    you: 'Скачайте счёт и оплатите его.',
  },
  assembling: {
    tab: 'Сборка',
    stage: 3, mode: 'work', offer: 'final', payment: 'paid',
    title: 'Собираем заказ',
    text: 'Оплата поступила, товары готовятся к отгрузке.',
    next: 'Сначала отгрузим позиции с коротким сроком, затем остальные.',
    you: 'Ничего не нужно.',
  },
  shipped: {
    tab: 'Отгружена',
    stage: 4, mode: 'done', offer: 'final', payment: 'paid',
    title: 'Заказ отгружен',
    text: 'Все согласованные позиции отгружены.',
    next: 'Состав заказа и счёт останутся на этой странице.',
    you: 'Проверьте количество при получении.',
  },
};

export const DEFAULT_STATE = 'matching';

const KEYS = Object.keys(STATES);
const nextTo = (state) => KEYS[KEYS.findIndex((key) => STATES[key] === state) + 1] ?? null;

// «Далее» есть, только пока ход за компанией. Если ждём покупателя, вперёд ведёт
// его действие (согласовать, оплатить), и пролистать этот шаг нельзя.
export function neighbours(state) {
  return {
    prev: KEYS[KEYS.findIndex((key) => STATES[key] === state) - 1] ?? null,
    next: state.mode === 'work' ? nextTo(state) : null,
  };
}

// Секция трубы открывает первый экран этапа. У сборки экранов два (ждём оплату, собираем),
// поэтому открытая секция ведёт на следующий экран того же этапа, если он есть.
export function sectionTarget(stage, state) {
  if (stage !== state.stage) return KEYS.find((key) => STATES[key].stage === stage);
  const next = nextTo(state);
  return next && STATES[next].stage === stage ? next : null;
}

export const PAYMENTS = {
  none: { label: 'Счёта пока нет', tone: 'idle', note: 'Подготовим его, когда подберём товары.' },
  preliminary: { label: 'Пока не нужна', tone: 'idle', note: 'Счёт предварительный. Дождитесь согласования.' },
  due: { label: 'Ожидает оплаты', tone: 'action', note: 'Сумма согласована и больше не изменится.' },
  paid: { label: 'Оплачено', tone: 'done', note: 'Оплата получена полностью.' },
};
