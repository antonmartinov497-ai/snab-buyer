import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUp, ChevronRight, Clock3, Download, FileText } from 'lucide-react'
import { model, money, needsAnswer, positions, stages, type OrderView } from './order'
import { ProductDefs, ProductImage } from './ProductImage'
import { progressSteps } from './story'

type AccountPage = 'requests' | 'invoices' | 'request'
const requestHash = (number: string) => '#request-' + number

export function useAccountPage(orders: OrderView[]) {
  const [hash, setHash] = useState(() => location.hash)
  const previous = useRef(hash)
  const current = hash === '#goods' ? orders[0] : orders.find((o) => hash === requestHash(o.number))
  const number = current?.number ?? orders[0]?.number
  useEffect(() => {
    const navigate = () => setHash(location.hash)
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useLayoutEffect(() => {
    if (!number) return
    if (hash === '#goods') {
      document.getElementById('goods')?.scrollIntoView()
    } else if (previous.current !== hash) {
      window.scrollTo(0, 0)
      document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
    }
    previous.current = hash
  }, [number, hash])
  const page: AccountPage = current ? 'request' : hash === '#invoices' ? 'invoices' : 'requests'
  return { page, current }
}

export function AccountNav({ page }: { page: AccountPage }) {
  return (
    <nav className="account-nav" aria-label="Кабинет покупателя">
      <a
        href="#requests"
        aria-current={page === 'requests' ? 'page' : page === 'request' ? 'location' : undefined}
      >
        {page === 'request' && <ArrowLeft size={15} aria-hidden="true" />}
        Мои заявки
      </a>
      <a href="#invoices" aria-current={page === 'invoices' ? 'page' : undefined}>
        Счета
      </a>
    </nav>
  )
}

function RequestSummary({ view }: { view: OrderView }) {
  const { number, stage, amount, invoice, matched, items } = view
  const step = progressSteps(view)[stage]
  const id = 'request-' + number + '-title'
  return (
    <article className="registry-row request-summary" data-stage={stage} aria-labelledby={id}>
      <div className="request-info">
        <div className="request-head">
          <h2 id={id}>Заявка №{number}</h2>
          <span className="request-status" data-stage={stage}>
            <span className="sr-only">Текущий статус </span>
            {step.title}
          </span>
        </div>
        <div className="request-items" aria-hidden="true">
          {items.map((item) => (
            <span key={item.id} data-pending={item.status === 'pending'} data-choice={item.status === 'choice'}>
              <ProductImage id={model(item)} />
              {item.status === 'pending' && <Clock3 size={15} />}
              {item.status === 'choice' && <b>{view.alternatives.length}</b>}
            </span>
          ))}
        </div>
        <p>{step.detail}</p>
      </div>
      <div className="request-actions">
        {view.minimum !== null && amount !== null ? (
          <div className="request-amount">
            <small>
              {view.choosing
                ? 'С учётом выбора'
                : invoice
                  ? 'Счёт за ' + matched + ' ' + positions(matched)
                  : 'Сумма предложения'}
            </small>
            <strong>
              {view.choosing ? 'от ' : ''}
              {money(view.minimum)}
            </strong>
          </div>
        ) : (
          <p>Счёт ещё не выставлен</p>
        )}
        <a className="primary open-request" href={requestHash(number)} aria-describedby={id}>
          Открыть заявку
          <ArrowRight size={17} />
        </a>
        {invoice && (
          <a className="quick-invoice" href={invoice.url} download={invoice.filename}>
            <Download size={15} /> Скачать счёт PDF
          </a>
        )}
      </div>
    </article>
  )
}

function InvoiceRow({ view }: { view: OrderView }) {
  const { invoice, number, matched, amount, payment } = view
  if (!invoice || amount === null) return null
  return (
    <article className="registry-row" aria-label={'Счёт №' + invoice.number}>
      <div>
        <small>Номер счёта</small>
        <strong>№ {invoice.number}</strong>
      </div>
      <div>
        <small>Основание</small>
        <a className="registry-link" href={requestHash(number)}>
          Заявка №{number}
          <ChevronRight size={16} />
        </a>
      </div>
      <div>
        <small>Оплата</small>
        <strong>{payment === 'paid' ? 'Получена' : 'Пока не поступила'}</strong>
      </div>
      <div>
        <small>
          За {matched} {positions(matched)}
        </small>
        <strong>{money(amount)}</strong>
      </div>
      <a className="primary" href={invoice.url} download={invoice.filename}>
        <Download size={17} /> Скачать счёт
      </a>
    </article>
  )
}

export function AccountList({ orders, invoices }: { orders: OrderView[]; invoices: boolean }) {
  const [onlyAction, setOnlyAction] = useState(false)
  const waiting = orders.filter((order) => needsAnswer(order.stage))
  const filtered = onlyAction && waiting.length > 0 && !invoices
  const rows = invoices ? orders.filter((o) => o.invoice) : filtered ? waiting : orders
  return (
    <main className="wrap registry">
      <ProductDefs />
      <div className="registry-title">
        <h1 tabIndex={-1}>{invoices ? 'Счета' : 'Мои заявки'}</h1>
        <span>{orders[0].payer.name}</span>
        {!invoices && waiting.length > 0 && (
          <div className="filters order-filters" role="group" aria-label="Отбор заявок">
            <button aria-pressed={!filtered} onClick={() => setOnlyAction(false)}>
              Все <span>{orders.length}</span>
            </button>
            <button className="pending" aria-pressed={filtered} onClick={() => setOnlyAction(true)}>
              Нужен ответ <span>{waiting.length}</span>
            </button>
          </div>
        )}
      </div>
      <div className="registry-list">
        {rows.map((o) =>
          invoices ? <InvoiceRow key={o.number} view={o} /> : <RequestSummary key={o.number} view={o} />,
        )}
      </div>
      {invoices && !rows.length && (
        <section className="empty-register">
          <FileText size={32} />
          <h2>Счетов пока нет</h2>
          <a href="#requests" className="registry-link">
            Мои заявки
          </a>
        </section>
      )}
    </main>
  )
}

export function showStatus() {
  window.scrollTo(0, 0)
  document.querySelector<HTMLElement>('.page-title h1')?.focus({ preventScroll: true })
}

// Внизу длинного списка оставляем номер заявки и её фактический этап под рукой.
export function OrderBar({ view }: { view: OrderView }) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const header = document.querySelector('.intro')!
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.boundingClientRect.bottom <= 0))
    observer.observe(header)
    return () => observer.disconnect()
  }, [])
  if (!visible) return null
  return (
    <div className="order-bar">
      <div className="wrap">
        <strong>Заявка №{view.number}</strong>
        <span>{stages[view.stage]}</span>
        <button onClick={showStatus} aria-label="К ходу обработки">
          <b>Ход обработки</b>
          <ArrowUp size={17} />
        </button>
      </div>
    </div>
  )
}
