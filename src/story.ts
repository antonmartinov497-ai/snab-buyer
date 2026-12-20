import { money, positions, stages, variants, type OrderView, type Stage } from './order.ts'
import { shippingGroups } from './shipping.ts'

export type Action = 'all' | 'matched' | 'invoice' | 'pending' | 'choose' | 'approve' | 'schedule' | 'payer'

export interface Chapter {
  label: string
  caption: string
  action: Action
  button: string
}

export const countText = (n: number) => n + ' ' + positions(n)
export function stageKeys(view: OrderView): Stage[] {
  return view.choice
    ? ['received', 'matching', 'choosing', 'review', 'approved']
    : ['received', 'matching', 'review', 'approved']
}

export function progressSteps(view: OrderView) {
  const { total, matched, amount, paidOn } = view
  const suggestions = matched + ' из ' + countText(total)
  const wait = 'Пока от вас ничего не требуется.'
  const chosen = view.choiceItem
  const pending =
    view.waiting.length === 1 ? 'по позиции «' + view.waiting[0].clientName + '»' : 'по остальным товарам'
  const price = amount === null ? '' : ' на ' + money(amount)
  return {
    received: {
      upcoming: 'Приём заявки',
      completed: 'Заявка принята · ' + countText(total),
      title: stages.received,
      detail: 'Получили ' + countText(total) + '. Проверим размеры и запросим предложения у поставщиков.',
      note: wait,
    },
    matching: {
      upcoming: 'Подбор товаров',
      completed: view.choice ? 'Получили варианты по всем позициям' : 'Подобрали ' + suggestions,
      title: stages.matching,
      detail: 'Подобрали ' + suggestions + '. Ждём ответа поставщика ' + pending + '.',
      note: wait,
    },
    choosing: {
      upcoming: 'Выбор товара',
      completed: 'Вы выбрали ' + (chosen?.supplierSku ?? 'товар'),
      title: stages.choosing,
      detail: chosen
        ? '«' +
          chosen.clientName +
          '», ' +
          chosen.quantity +
          ' ' +
          chosen.unit +
          ' Сравните ' +
          variants(view.alternatives.length) +
          ' по цене и сроку отгрузки.'
        : '',
      note: 'Нужен ваш выбор.',
    },
    review: {
      upcoming: 'Проверка предложения',
      completed: 'Вы проверили товары и сроки',
      title: stages.review,
      detail: 'Подобрали ' + countText(matched) + price + '. Проверьте состав и сроки перед согласованием.',
      note: 'Нужен ваш ответ.',
    },
    approved: {
      upcoming: 'Согласование заказа',
      completed: 'Предложение согласовано',
      title: stages.approved,
      detail:
        'Вы согласовали ' +
        countText(matched) +
        '. ' +
        (paidOn
          ? 'Оплата поступила. Сроки отгрузки указаны в графике.'
          : 'Счёт готов. Сроки отгрузки считаем со дня оплаты.'),
      note: paidOn ? 'Пока от вас ничего не требуется.' : 'Учебный счёт оплачивать не нужно.',
    },
  }
}

export function chapters(view: OrderView): Chapter[] {
  const { stage, matched, total, amount, invoice, choiceItem } = view
  const all = countText(total)
  const ready = countText(matched)
  const first: Chapter = {
    label: 'Заявка',
    caption: 'В заявке ' + all + '. Список уже у нас.',
    action: 'all',
    button: 'К товарам',
  }
  const goods: Chapter = {
    label: 'Товары',
    caption: 'Нажмите на товар, чтобы проверить название и количество.',
    action: 'all',
    button: 'Весь список',
  }
  if (stage === 'received' || amount === null) {
    return [
      first,
      goods,
      {
        label: 'Цены',
        caption: 'Ждём предложения. Счёт ещё не выставлен.',
        action: 'all',
        button: 'К товарам',
      },
      {
        label: 'Данные',
        caption: 'Можете проверить данные плательщика, пока идёт подбор.',
        action: 'payer',
        button: 'Реквизиты',
      },
    ]
  }

  first.caption = invoice
    ? 'В счёт вошли ' + ready + ' на ' + money(amount) + '.'
    : view.choosing
      ? 'В заявке ' + all + '. Для позиции №' + choiceItem?.id + ' нужен ваш выбор.'
      : view.pending
        ? 'Подобрали ' + matched + ' из ' + all + ' на ' + money(amount) + '.'
        : 'Все товары подобраны. Предложение на ' + money(amount) + '.'
  goods.caption = 'Выберите товар, чтобы сравнить его с вашей заявкой и узнать цену.'
  if (view.pending) {
    goods.action = 'matched'
    goods.button = 'Все ' + matched
  }

  const sheet: Chapter = invoice
    ? {
        label: 'Счёт',
        caption:
          'В счёте ' +
          ready +
          ' на ' +
          money(amount) +
          '.' +
          (view.separate ? ' Позиция №' + view.separate.id + ' в сумму не входит.' : ''),
        action: 'invoice',
        button: 'Скачать PDF',
      }
    : {
        label: 'Сумма',
        caption: view.choosing
          ? money(amount) + ' за ' + ready + '. Ещё нужно выбрать товар в позиции №' + choiceItem?.id + '.'
          : ready + ' на ' + money(amount) + '. Счёт появится после согласования.',
        action: 'all',
        button: 'К товарам',
      }
  let end: Chapter
  if (stage === 'matching') {
    const item = view.items.find((i) => i.status === 'pending')!
    end = {
      label: item.clientName.split(' ')[0].length <= 8 ? item.clientName.split(' ')[0] : 'Подбор',
      caption:
        item.clientName + ', ' + item.quantity + ' ' + item.unit + ' Обновим предложение, когда узнаем цену.',
      action: 'pending',
      button: 'Позиция №' + item.id,
    }
  } else if (stage === 'choosing') {
    end = {
      label: 'Выбор',
      caption:
        choiceItem!.clientName +
        ', ' +
        choiceItem!.quantity +
        ' ' +
        choiceItem!.unit +
        ' Сравните итоговые суммы и сроки отгрузки.',
      action: 'choose',
      button: 'Сравнить варианты',
    }
  } else if (stage === 'review' && choiceItem) {
    end = {
      label: 'Ответ',
      caption:
        'В предложении ' +
        choiceItem.supplierSku +
        (choiceItem.shippingEta
          ? '. Отгрузка через ' + choiceItem.shippingEta.replace('-', '–') + '.'
          : '. Срок отгрузки уточняется.'),
      action: 'choose',
      button: 'Изменить выбор',
    }
  } else if (stage === 'review') {
    end = {
      label: 'Ответ',
      caption: 'Сверьте состав и сроки. Если всё подходит, согласуйте предложение.',
      action: 'all',
      button: 'К товарам',
    }
  } else {
    end = {
      label: 'Сроки',
      caption: view.paidOn
        ? 'Проверьте даты отгрузки каждой партии.'
        : 'Выберите дату оплаты и посмотрите, когда отгрузят каждую партию.',
      action: 'schedule',
      button: view.paidOn ? 'Открыть график' : 'Рассчитать даты',
    }
  }
  return [first, goods, sheet, end]
}

export function dispatchLayout(view: OrderView) {
  return shippingGroups(view.items).flatMap(({ lines }, row) =>
    lines.map((item, index) => ({
      id: item.id,
      row,
      count: lines.length,
      index,
    })),
  )
}
