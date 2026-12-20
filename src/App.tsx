import { useEffect, useRef, useState } from 'react'
import { Building2, ChevronDown, Download, FileText, Truck } from 'lucide-react'
import logo from './mark.svg'
import { loadOrders, updateOrder, StaleOrder, type Change } from './api'
import { money, positions, type OrderView, type Item } from './order'
import { AccountNav, AccountList, useAccountPage, OrderBar, showStatus } from './Account'
import { OrderStory } from './OrderStory'
import { Details, Products, type ProductList } from './Products'
import { Dialog, Payer, Schedule } from './Dialogs'
import { Approval, type Reply } from './Approval'

type Popup = 'payer' | 'schedule' | Reply | Item

function Invoice({ view, open }: { view: OrderView; open: (target: Reply) => void }) {
  const { invoice, amount, payment, matched, minimum, choosing, pending } = view
  return (
    <section className="invoice" aria-label="Счёт и оплата">
      {amount === null || minimum === null ? (
        <div className="wrap empty-invoice">
          <FileText size={26} />
          <div>
            <h2>Счёт ещё не выставлен</h2>
            <p>Когда поставщики подтвердят цены, здесь появятся стоимость товаров и счёт.</p>
          </div>
        </div>
      ) : !invoice ? (
        <div className="wrap bill">
          <div className="document">
            <h2>{choosing ? 'Стоимость заявки' : 'Предложение'}</h2>
            <p>Счёт пока не выставлен</p>
          </div>
          <div className="estimate">
            <strong className="amount">
              {choosing ? 'от ' : ''}
              {money(minimum)}
            </strong>
            <p>
              {choosing
                ? 'Без позиции №' +
                  view.choiceItem?.id +
                  ' — ' +
                  money(amount) +
                  '. Итог зависит от выбора товара.'
                : 'За ' + matched + ' ' + positions(matched) + '. Счёт появится после согласования.'}
            </p>
          </div>
          {view.choice && (
            <button className="outline" onClick={() => open('choose')}>
              {choosing ? 'Сравнить варианты' : 'Изменить выбор'}
            </button>
          )}
        </div>
      ) : (
        <div className="wrap bill">
          <div className="document">
            <h2>Счёт № {invoice.number}</h2>
            <p className="payment">{payment === 'paid' ? 'Оплата получена' : 'Оплата пока не поступила'}</p>
          </div>
          <div className="estimate">
            <strong className="amount">{money(amount)}</strong>
            <div>
              <p>
                За {matched} {positions(matched)}.
                {pending === 1 && ' Когда подберём последнюю, сумма может измениться.'}
                {pending > 1 && ' Когда подберём остальные, сумма может измениться.'}
              </p>
              {view.canReopen && (
                <button className="link-button" onClick={() => open('reopen')}>
                  Изменить выбор
                </button>
              )}
            </div>
          </div>
          <div className="file-action">
            <a className="primary download" href={invoice.url} download={invoice.filename}>
              <Download size={18} /> Скачать счёт <span>PDF</span>
            </a>
            <small>Учебный счёт, не для оплаты</small>
          </div>
        </div>
      )}
    </section>
  )
}

const initial = loadOrders()

export default function App() {
  const [orders, setOrders] = useState<OrderView[]>([])
  const { page, current } = useAccountPage(orders)
  const products = useRef<ProductList>(null)
  const [popup, setPopup] = useState<Popup | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => setPopup(null), [page, current?.number])
  useEffect(() => {
    initial
      .then(setOrders)
      .catch(() => setError('Не удалось загрузить заявки. Проверьте подключение к серверу.'))
  }, [])

  useEffect(() => {
    const title = current ? 'Заявка №' + current.number : page === 'requests' ? 'Мои заявки' : 'Счета'
    document.title = title + ' · Снаб'
  }, [current, page])

  const close = () => setPopup(null)
  async function save(change: Change) {
    if (saving || !current) return
    setSaving(true)
    try {
      const updated = await updateOrder(current, change)
      setOrders((rows) => rows.map((row) => (row.number === updated.number ? updated : row)))
      requestAnimationFrame(showStatus)
    } catch (reason) {
      setError(
        reason instanceof StaleOrder
          ? reason.message
          : 'Не удалось сохранить ответ. Обновите данные и повторите попытку.',
      )
    } finally {
      close()
      setSaving(false)
    }
  }

  if (error)
    return (
      <main className="wrap startup" role="alert">
        <p>{error}</p>
        <button className="outline" onClick={() => location.reload()}>
          Обновить данные
        </button>
      </main>
    )
  if (!orders.length)
    return (
      <main className="wrap startup" role="status">
        Загружаем кабинет…
      </main>
    )

  const payer = orders[0].payer
  function inspect(item: Item) {
    setPopup(item.status === 'choice' ? 'choose' : item)
  }
  return (
    <>
      <header>
        <div className="wrap header-inner">
          <a href="#requests" className="brand" aria-label="Снаб, главная страница кабинета">
            <img src={logo} alt="" width="34" height="36" />
            Снаб
          </a>
          <span className="subtitle">Кабинет покупателя</span>
          <AccountNav page={page} />
          <button className="company" onClick={() => setPopup('payer')} aria-haspopup="dialog">
            <Building2 size={19} />
            <span>{payer.name}</span>
            <b>Реквизиты</b>
            <ChevronDown size={16} />
          </button>
        </div>
      </header>
      {current ? (
        <main key={current.number}>
          <OrderBar view={current} />
          <div className="overview">
            <div className="wrap">
              <OrderStory
                view={current}
                modalOpen={!!popup}
                open={(target) => (typeof target === 'object' ? inspect(target) : setPopup(target))}
                showProducts={(filter) => products.current?.show(filter)}
              />
            </div>
          </div>
          <Invoice view={current} open={setPopup} />
          <div className="wrap" id="goods" tabIndex={-1}>
            <Products
              key={current.revision}
              ref={products}
              view={current}
              inspect={inspect}
              schedule={() => setPopup('schedule')}
            />
          </div>
        </main>
      ) : (
        <AccountList orders={orders} invoices={page === 'invoices'} />
      )}
      {current && popup && typeof popup === 'object' && <Details item={popup} close={close} />}
      {popup === 'payer' && (
        <Dialog title="Реквизиты покупателя" close={close}>
          <Payer payer={payer} />
        </Dialog>
      )}
      {current && popup === 'schedule' && (
        <Dialog title="График отгрузки" close={close} icon={<Truck size={24} />}>
          <Schedule view={current} />
        </Dialog>
      )}
      {current && (popup === 'choose' || popup === 'approve' || popup === 'reopen') && (
        <Approval
          key={popup}
          view={current}
          mode={popup}
          save={save}
          switchMode={setPopup}
          close={close}
          saving={saving}
        />
      )}
    </>
  )
}
