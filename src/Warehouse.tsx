import { useEffect, useMemo, useRef, useState } from 'react'
import { type Item, model, money, variants, type OrderView } from './order'
import type { createWarehouse } from './scene/warehouse'
import { between, sampleCell } from './scene/sequence'
import { dateWindow, shippingGroups } from './shipping'
import { Parcel } from './Parcel'
import { ProductImage } from './ProductImage'

type Model = ReturnType<typeof createWarehouse>
interface Props {
  view: OrderView
  position: number
  inspect: (item: Item) => void
}

function Drawing({ item }: { item: Item }) {
  const size = item.clientName.match(/(?:DN|Ду)\s*(\d+)(?:\/(\d+))?/)
  const angle = item.clientName.match(/\d+°/)
  if (!size || !angle || ![5, 10].includes(model(item))) return null
  return (
    <svg className="dimensions" viewBox="0 0 1080 600" aria-hidden="true">
      <g fill="none" stroke="#bfd3e7" strokeWidth="2.5">
        <path d="M288 352 176 252H42" />
        <path d="M384 166 582 67H756" />
        <path d="M461 189 540 271 656 225M493 222 Q516 190 599 247" />
        <circle cx="288" cy="352" r="5" fill="#fff" />
        <circle cx="384" cy="166" r="5" fill="#fff" />
      </g>
      <g fill="#eaf4ff" fontSize="33" fontWeight="550">
        <text x="42" y="226">
          DN{size[1]}
        </text>
        <text x="624" y="51">
          DN{size[2] ?? size[1]}
        </text>
        <text x="530" y="189">
          {angle[0]}
        </text>
      </g>
    </svg>
  )
}

export function Warehouse({ view, position, inspect }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const scene = useRef<Model | null>(null)
  const [fallback, setFallback] = useState(false)
  const [hover, setHover] = useState(-1)
  const quoted = view.amount !== null
  const onSamples = position >= 0.96 && position <= 1.05
  const active = onSamples ? hover : -1
  const state = useRef({ view, position, active })
  useEffect(() => {
    state.current = { view, position, active }
    scene.current?.render(view, position, active)
  }, [view, position, active])

  useEffect(() => {
    const canvas = canvasRef.current!
    let cancelled = false
    const fail = () => {
      if (!cancelled) setFallback(true)
    }
    const restore = () => {
      if (!cancelled && scene.current) setFallback(false)
    }
    canvas.addEventListener('webglcontextlost', fail)
    canvas.addEventListener('webglcontextrestored', restore)
    async function init() {
      if (!window.WebGL2RenderingContext) return fail()
      const { createWarehouse } = await import('./scene/warehouse')
      if (cancelled) return
      const { view, position, active } = state.current
      scene.current = createWarehouse(canvas, view)
      scene.current.render(view, position, active)
    }
    init().catch(fail)
    return () => {
      cancelled = true
      canvas.removeEventListener('webglcontextlost', fail)
      canvas.removeEventListener('webglcontextrestored', restore)
      scene.current?.destroy()
      scene.current = null
    }
  }, [])

  const pending = view.separate
  const apart = view.items.findIndex((item) => item === pending)
  const batches = useMemo(() => (view.stage === 'approved' ? shippingGroups(view.items) : []), [view])
  const last = between(position, 2.77, 3)
  const labels = between(position, 0.84, 1) * (1 - between(position, 1.01, 1.18))
  const chapter = Math.round(position)
  const showParts = onSamples || (fallback && chapter === 1)
  const sampleHover = pending ? view.items[active] : undefined
  return (
    <div className="warehouse">
      <div className="stage-viewport">
        <canvas ref={canvasRef} aria-hidden="true" hidden={fallback} />
        {fallback && chapter === 0 && <Parcel />}
        <div className="scene-overlay">
          {((labels > 0 && !fallback) || showParts) && (
            <div className="parts" style={{ opacity: fallback ? 1 : labels }}>
              {view.items.map((item, i) => {
                if (i === apart) return null
                const cell = sampleCell(i, view.total, apart)
                return (
                  <button
                    key={item.id}
                    className="sample"
                    disabled={!showParts}
                    style={{
                      width: 18.3 * cell.scale + '%',
                      height: 27.2 * cell.scale + '%',
                      left: 50 + (cell.x / 10.8) * 100 + '%',
                      top: 50 - (cell.y / 6) * 100 + '%',
                    }}
                    onPointerEnter={() => setHover(i)}
                    onPointerLeave={() => setHover(-1)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(-1)}
                    onClick={() => inspect(item)}
                    aria-haspopup="dialog"
                    aria-label={'Позиция ' + item.id + '. ' + item.clientName}
                  >
                    {fallback && <ProductImage id={model(item)} />}
                    <span>{item.id}</span>
                  </button>
                )
              })}
            </div>
          )}
          {quoted && pending && position > 0.78 && position < 2.32 && (
            <button
              className="loose"
              disabled={position < 0.96 || position > 2.05}
              onClick={() => inspect(pending)}
              aria-haspopup="dialog"
              style={{ opacity: between(position, 0.78, 0.96) * (1 - between(position, 2, 2.32)) }}
            >
              <span>
                № {pending.id} · {pending.quantity} {pending.unit}
              </span>
              {fallback && <ProductImage id={model(pending)} />}
              <strong>{view.choosing ? variants(view.alternatives.length) : 'В подборе'}</strong>
            </button>
          )}
          {sampleHover && (
            <div className="sample-info" role="tooltip">
              <span>{sampleHover.clientName}</span>
              <strong>
                {sampleHover.lineTotalKopecks !== null
                  ? money(sampleHover.lineTotalKopecks)
                  : sampleHover.quantity + ' ' + sampleHover.unit}
              </strong>
            </div>
          )}
          {fallback && chapter === 2 && (
            <div className="paper-fallback">
              <span>
                {view.invoice
                  ? 'Счёт №' + view.invoice.number
                  : quoted
                    ? 'Предложение'
                    : 'Заявка №' + view.number}
              </span>
              <strong>{view.amount === null ? 'Цены уточняются' : money(view.amount)}</strong>
            </div>
          )}
          {last > 0 && (
            <div className="outcome" style={{ opacity: last }}>
              {view.stage === 'matching' && pending && (
                <>
                  {!fallback && <Drawing item={pending} />}
                  {fallback && <ProductImage id={model(pending)} />}
                  <button
                    className="open-tee"
                    onClick={() => inspect(pending)}
                    aria-haspopup="dialog"
                    aria-label={pending.clientName + ', открыть характеристики'}
                  />
                </>
              )}
              {view.choosing && pending && (
                <>
                  {fallback && (
                    <div className="valve-image">
                      <ProductImage id={model(pending)} />
                    </div>
                  )}
                  <div className="sample-prices">
                    {view.alternatives.map((offer) => (
                      <div key={offer.supplierSku}>
                        <span>
                          {offer.supplierSku} · {offer.shippingEta.split(' после')[0].replace('-', '–')}
                        </span>
                        <strong>{money(offer.total)}</strong>
                      </div>
                    ))}
                    <span>За всю заявку</span>
                  </div>
                  <button
                    className="open-options"
                    onClick={() => inspect(pending)}
                    aria-label={'Сравнить варианты для позиции ' + pending.id}
                  />
                </>
              )}
              {fallback && view.stage === 'review' && !view.choiceItem && view.amount !== null && (
                <div className="paper-fallback">{money(view.amount)}</div>
              )}
              {view.stage === 'review' && view.choiceItem && (
                <>
                  {fallback && (
                    <div className="valve-image selected">
                      <ProductImage id={model(view.choiceItem)} />
                    </div>
                  )}
                  {fallback && <div className="paper-fallback">{money(view.amount!)}</div>}
                  <span className="split-receipt">{money(view.amount!)}</span>
                  <span className="split-fitting">{view.choiceItem.supplierSku}</span>
                </>
              )}
              {view.stage === 'approved' &&
                batches.map((group, i) => (
                  <div className={'shipment shipment-' + (batches.length === 1 ? 'only' : i)} key={group.eta}>
                    <span>
                      {view.paidOn ? dateWindow(view.paidOn, group.eta) : group.eta.split(' после')[0]}
                    </span>
                    <strong>{money(group.amount)}</strong>
                    {fallback && (
                      <div>
                        {group.lines.map((item) => (
                          <ProductImage key={item.id} id={model(item)} />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              {view.stage === 'received' && (
                <div className="payer-preview">
                  <strong>{view.payer.name}</strong>
                  <span>ИНН {view.payer.inn}</span>
                  <span>КПП {view.payer.kpp}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
