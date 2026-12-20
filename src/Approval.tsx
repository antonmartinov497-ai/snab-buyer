import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { model, money, positions, type OrderView } from './order'
import type { Change } from './api'
import { Dialog } from './Dialogs'
import { ProductImage } from './ProductImage'

export type Reply = 'choose' | 'approve' | 'reopen'

interface Props {
  view: OrderView
  mode: Reply
  close: () => void
  save: (change: Change) => void
  switchMode: (target: Reply) => void
  saving: boolean
}

export function Approval({ view, mode, save, close, switchMode, saving }: Props) {
  const { choice, choiceItem: item, alternatives, matched, amount } = view
  const [picked, setPicked] = useState(choice?.selectedSku ?? '')
  if (mode === 'reopen')
    return (
      <Dialog title="Вернуться к выбору товара?" close={close}>
        <p>
          Счёт № {view.invoice?.number} перестанет действовать. Позиции заявки сохранятся. После нового
          согласования появится счёт на выбранный вариант.
        </p>
        <div className="actions">
          <button className="primary" disabled={saving} onClick={() => save({ action: 'reopen' })}>
            Вернуться к выбору
          </button>
          <button className="outline" disabled={saving} onClick={close}>
            Оставить как есть
          </button>
        </div>
      </Dialog>
    )
  if (mode === 'approve' && amount !== null)
    return (
      <Dialog title={'Согласование заявки №' + view.number} close={close}>
        <p>Проверьте товары и сроки отгрузки. После согласования появится учебный счёт.</p>
        <ul className="check-lines">
          {view.items.map((line) => (
            <li key={line.id}>
              <div>
                {line.supplierName}
                <small>
                  {line.quantity} {line.unit} × {money(line.unitPriceKopecks!)}
                </small>
                <small>{line.shippingEta?.replace('-', '–')}</small>
              </div>
              <strong>{money(line.lineTotalKopecks!)}</strong>
            </li>
          ))}
        </ul>
        <div className="check-total">
          <span>
            Итого за {matched} {positions(matched)}
          </span>
          <strong>{money(amount)}</strong>
        </div>
        <div className="actions">
          <button className="primary" disabled={saving} onClick={() => save({ action: 'approve' })}>
            Согласовать {matched} {positions(matched)}
          </button>
          {choice && (
            <button className="outline" disabled={saving} onClick={() => switchMode('choose')}>
              Изменить выбор
            </button>
          )}
        </div>
      </Dialog>
    )
  if (!item || !choice) return null
  const selected = alternatives.find((o) => o.supplierSku === picked)
  const min = Math.min(...alternatives.map((o) => o.total))
  return (
    <Dialog title="Выбор товара" close={close}>
      <div className="offer-title">
        <ProductImage id={selected?.modelId ?? model(item)} />
        <div>
          <small>
            Позиция №{item.id} в заявке №{view.number}
          </small>
          <strong>
            {item.clientName}, {item.quantity} {item.unit}
          </strong>
        </div>
      </div>
      <fieldset className="offer-options">
        <legend>Какой вариант включить в предложение?</legend>
        {alternatives.map((offer) => (
          <label key={offer.supplierSku}>
            <input
              type="radio"
              name="offer"
              checked={picked === offer.supplierSku}
              onChange={() => setPicked(offer.supplierSku)}
              disabled={saving}
            />
            <span className="option-name">
              <strong>{offer.supplierName}</strong>
              <small>
                {offer.supplierSku} · {money(offer.unitPriceKopecks)} за {item.unit}
              </small>
            </span>
            <span className="option-eta">Отгрузка через {offer.shippingEta.replace('-', '–')}</span>
            <strong className="option-amount">{money(offer.line)}</strong>
          </label>
        ))}
      </fieldset>
      <div aria-live="polite">
        <div className="check-total">
          <span>За всю заявку</span>
          <strong>{selected ? money(selected.total) : 'от ' + money(min)}</strong>
        </div>
        <small>
          {selected && selected.total > min
            ? 'На ' + money(selected.total - min) + ' дороже самого доступного варианта.'
            : 'В сумму входят остальные товары заявки.'}{' '}
          Счёт появится после согласования.
        </small>
      </div>
      <div className="actions">
        <button
          className="primary"
          disabled={saving || !selected || picked === choice.selectedSku}
          onClick={() => save({ action: 'choice', sku: picked })}
        >
          {saving ? 'Сохраняем…' : 'Сохранить выбор'} <ArrowRight size={16} />
        </button>
      </div>
    </Dialog>
  )
}
