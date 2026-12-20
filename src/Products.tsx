import { useImperativeHandle, useState, type Ref } from 'react'
import { ArrowRight, Check, ChevronRight, Clock3, Search, Truck, X } from 'lucide-react'
import { findItems, model, money, positions, type Filter, type Item, type OrderView } from './order'
import { compareMarks } from './spec'
import { Copy, Dialog } from './Dialogs'
import { ProductDefs, ProductImage } from './ProductImage'

const formatName = (name: string) => name.replace(/(\d) (мм|м)(?![а-я])/gi, '$1\u00a0$2')

export function Details({ item, close }: { item: Item; close: () => void }) {
  const marks = item.supplierName ? compareMarks(item.clientName, item.supplierName) : []
  const clarify = marks.some((mark) => mark.result === 'clarify')
  const question =
    'Подскажите, пожалуйста, труба ' +
    item.supplierSku +
    ' изготовлена из НПВХ? В предложении указан ПВХ, а в заявке нужен именно НПВХ.'
  return (
    <Dialog title={'Позиция №' + item.id} close={close}>
      <div className="spec-names">
        <small>Ваша заявка</small>
        <strong>{item.clientName}</strong>
        <small>Предложение поставщика</small>
        {item.supplierName ? (
          <div className="offered">
            <ProductImage id={model(item)} />
            <span>
              <strong>{formatName(item.supplierName)}</strong>
              <small>{item.supplierSku}</small>
            </span>
          </div>
        ) : (
          <strong>
            Ожидает подбора · {item.quantity} {item.unit}
          </strong>
        )}
      </div>
      {marks.length > 0 && (
        <>
          <h3>Сверка по названиям</h3>
          <dl className="marks">
            {marks.map((mark) => (
              <div key={mark.title}>
                <dt>{mark.title}</dt>
                <dd>
                  <span>{mark.requested}</span>
                  <ArrowRight size={14} />
                  <span>{mark.offered}</span>
                </dd>
                {mark.result === 'equal' ? (
                  <b className="match">
                    <Check size={16} /> <span>Совпадает</span>
                  </b>
                ) : (
                  <b className="warning">{mark.result === 'different' ? 'Отличается' : 'Уточнить'}</b>
                )}
              </div>
            ))}
          </dl>
          {clarify ? (
            <div className="question">
              <div>
                <strong>Вопрос поставщику</strong>
                <Copy label="Скопировать вопрос поставщику" text={question} />
              </div>
              <p>{question}</p>
            </div>
          ) : (
            <small>
              Сверка учитывает только то, что указано в названиях. Она не гарантирует совместимость.
            </small>
          )}
        </>
      )}
      {item.status === 'matched' ? (
        <div className="item-total">
          <div>
            {item.quantity} {item.unit} × {money(item.unitPriceKopecks!)}
            <strong>{money(item.lineTotalKopecks!)}</strong>
          </div>
          <small>Отгрузка: {item.shippingEta?.replace('-', '–') ?? 'срок уточняется'}</small>
        </div>
      ) : (
        <p>Пока нет цены и срока отгрузки. Позиция не входит в счёт и итоговую сумму.</p>
      )}
    </Dialog>
  )
}

function Row({ item, open }: { item: Item; open: () => void }) {
  const eta = item.shippingEta
    ?.replace('-', '–')
    .replace(/ рабочих (дня|дней)/, ' раб. $1')
    .split(' после ')
  const ready = item.status === 'matched'
  const choice = item.status === 'choice'
  return (
    <tr onClick={open} className={ready ? '' : 'pending'}>
      <td className="num">{item.id}</td>
      <td className="requested">
        <button
          onClick={(event) => {
            event.stopPropagation()
            open()
          }}
          aria-haspopup="dialog"
        >
          <small>Ваша заявка · №{item.id}</small>
          {formatName(item.clientName)}
        </button>
      </td>
      <td className="arrow">
        <ArrowRight size={16} />
      </td>
      <td className="proposal">
        {ready ? (
          <div className="offered">
            <ProductImage id={model(item)} />
            <span>
              <small className="mobile">Предложение поставщика</small>
              {formatName(item.supplierName!)}
              <small>{item.supplierSku}</small>
            </span>
          </div>
        ) : (
          <div className="pending-copy">
            {choice ? (
              <>
                <b>
                  Выбрать вариант <ChevronRight size={15} />
                </b>
                <small>Сравнить цены и сроки</small>
              </>
            ) : (
              <>
                <b>
                  <Clock3 size={15} />
                  Ожидает подбора
                </b>
                <small>Не входит в счёт</small>
              </>
            )}
          </div>
        )}
      </td>
      <td className="qty">
        <small className="mobile">Кол-во</small>
        {item.quantity} {item.unit}
      </td>
      <td className="price">
        <small className="mobile">Цена за ед.</small>
        {ready ? money(item.unitPriceKopecks!) : '—'}
      </td>
      <td className="subtotal">
        <small className="mobile">Сумма</small>
        {ready ? money(item.lineTotalKopecks!) : '—'}
      </td>
      <td className="eta">
        <span className="mobile">
          <Truck size={15} />
          Отгрузка
        </span>
        {eta ? (
          <span>
            {eta[0]}
            {eta[1] && <small>после {eta[1]}</small>}
          </span>
        ) : choice ? (
          'Зависит от выбора'
        ) : (
          'Уточняется'
        )}
      </td>
      <td className="more">
        <ChevronRight size={17} />
      </td>
    </tr>
  )
}

export type ProductList = { show: (filter: Filter) => void }
interface ProductsProps {
  view: OrderView
  schedule: () => void
  inspect: (item: Item) => void
  ref: Ref<ProductList>
}

export function Products({ view, schedule, inspect, ref }: ProductsProps) {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  useImperativeHandle(
    ref,
    () => ({
      show(next: Filter) {
        setFilter(next)
        setQuery('')
        const list = document.getElementById('goods')
        list?.focus({ preventScroll: true })
        list?.scrollIntoView({ block: 'start' })
      },
    }),
    [],
  )
  const rows = findItems(view.items, filter, query)
  const filters: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: 'Все', count: view.total },
    { key: 'matched', label: 'Подобраны', count: view.matched },
    view.choosing
      ? { key: 'choice', label: 'На выбор', count: 1 }
      : { key: 'pending', label: 'В подборе', count: view.pending },
  ]
  return (
    <section className="panel products" aria-labelledby="products-title">
      <ProductDefs />
      <div className="toolbar">
        <h2 id="products-title">Товары</h2>
        <div className="filters" role="group" aria-label="Статус позиции">
          {filters
            .filter((row) => row.count)
            .map(({ key, label, count }) => (
              <button key={key} aria-pressed={key === filter} className={key} onClick={() => setFilter(key)}>
                {label}
                <span>{count}</span>
              </button>
            ))}
        </div>
        <div className="searchbox">
          <Search size={17} />
          <input
            aria-label="Поиск по названию или артикулу"
            placeholder="Поиск по товарам"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQuery('')
            }}
          />
          {query && (
            <button aria-label="Очистить поиск" onClick={() => setQuery('')}>
              <X size={15} />
            </button>
          )}
        </div>
        {view.matched > 0 && (
          <button className="outline schedule-btn" onClick={schedule} aria-haspopup="dialog">
            <Truck size={17} />
            График отгрузки
          </button>
        )}
      </div>
      <span className="sr-only" role="status">
        Найдено: {rows.length}
      </span>
      {rows.length ? (
        <table>
          <thead>
            <tr>
              <th className="num">№</th>
              <th className="requested">Ваша заявка</th>
              <th className="arrow" />
              <th className="proposal">Предложение поставщика</th>
              <th className="qty">Кол-во</th>
              <th className="price">Цена за ед.</th>
              <th className="subtotal">Сумма</th>
              <th className="eta">Отгрузка</th>
              <th className="more" />
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <Row key={item.id} item={item} open={() => inspect(item)} />
            ))}
          </tbody>
        </table>
      ) : (
        <div className="empty">
          <Search size={27} />
          <h3>Товаров не найдено</h3>
          <p>Проверьте название, артикул или выбранный фильтр.</p>
          <button
            className="outline"
            onClick={() => {
              setQuery('')
              setFilter('all')
            }}
          >
            Сбросить поиск и фильтр
          </button>
        </div>
      )}
      <div className="totals">
        <span>
          Показано {rows.length} из {view.total}
        </span>
        {view.amount !== null && (
          <span>
            {view.invoice ? 'Весь счёт' : 'Сумма'} за {view.matched} {positions(view.matched)}{' '}
            <strong>{money(view.amount)}</strong>
          </span>
        )}
      </div>
    </section>
  )
}
