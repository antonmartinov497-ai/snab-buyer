import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Copy as CopyIcon, X } from 'lucide-react'
import { money, positions, type OrderView } from './order'
import { shippingGroups, dateWindow } from './shipping'

type DialogProps = { title: string; close: () => void; children: ReactNode; icon?: ReactNode }

export function Dialog({ title, close, children, icon }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = ref.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-name"
      onCancel={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="dialog-body">
        <div className="dialog-head">
          {icon}
          <h2 id="dialog-name">{title}</h2>
          <button className="icon-btn" onClick={close} aria-label="Закрыть">
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Copy({ label, text }: { label: string; text: string }) {
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!message) return
    const id = setTimeout(() => setMessage(''), 2000)
    return () => clearTimeout(id)
  }, [message])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setMessage('Скопировано')
    } catch {
      setMessage('Нет доступа к буферу')
    }
  }
  return (
    <button className="icon-btn copy" onClick={copy} aria-label={label} title={label}>
      {message === 'Скопировано' ? <Check size={18} /> : <CopyIcon size={17} />}
      <span role="status">{message}</span>
    </button>
  )
}

export function Payer({ payer }: { payer: OrderView['payer'] }) {
  const { name, inn, kpp, address, email } = payer
  const lines = [
    ['Плательщик', name],
    ['ИНН', inn],
    ['КПП', kpp],
    ['Адрес', address],
    ['Эл. почта', email],
  ]
  return (
    <>
      <dl className="payer">
        {lines.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value}
              <Copy label={'Скопировать поле «' + label + '»'} text={value} />
            </dd>
          </div>
        ))}
      </dl>
      <p>Реквизиты учебные. Не используйте их для платежей.</p>
    </>
  )
}

export function Schedule({ view }: { view: OrderView }) {
  const [start, setStart] = useState(view.paidOn ?? '')
  return (
    <>
      <p>Поставщики указали сроки отгрузки со склада. Время в пути в них не входит.</p>
      <label className="date-entry">
        {view.paidOn ? 'Дата оплаты' : 'Предполагаемая дата оплаты'}
        <input
          type="date"
          readOnly={!!view.paidOn}
          min="2000-01-01"
          max="2099-12-31"
          value={start}
          onChange={(event) => setStart(event.target.value)}
        />
      </label>
      <small>
        Для оценки считаем рабочие дни со следующего дня, без субботы и воскресенья. Праздники не учитываем.
      </small>
      <div className="schedule">
        {shippingGroups(view.items).map(({ eta, lines, amount, units }) => {
          const dates = dateWindow(start, eta)
          return (
            <details key={eta}>
              <summary>
                <span>
                  <strong>{dates || eta.split(' после')[0]}</strong>
                  <small>
                    {dates ? eta : lines.length + ' ' + positions(lines.length) + ' · ' + units + ' шт.'}
                  </small>
                </span>
                <strong>{money(amount)}</strong>
                <ChevronDown size={17} />
              </summary>
              <ul>
                {lines.map((line) => (
                  <li key={line.id}>
                    <span>{line.clientName}</span>
                    <b>
                      {line.quantity} {line.unit}
                    </b>
                  </li>
                ))}
              </ul>
            </details>
          )
        })}
      </div>
      {view.pending > 0 && (
        <p>
          Без срока отгрузки:{' '}
          {view.items
            .filter((i) => i.status === 'pending')
            .map((i) => i.clientName + ', ' + i.quantity + ' ' + i.unit)
            .join(', ')}
        </p>
      )}
      {view.choosing && <p>Позицию №{view.choiceItem?.id} добавим в график после выбора варианта.</p>}
    </>
  )
}
