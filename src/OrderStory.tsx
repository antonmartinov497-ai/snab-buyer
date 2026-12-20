import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  Maximize,
  Minimize,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Truck,
} from 'lucide-react'
import { Copy } from './Dialogs'
import { needsAnswer, type Item, type OrderView } from './order'
import { chapters, progressSteps, stageKeys, type Chapter } from './story'
import { usePlayback } from './usePlayback'
import { Warehouse } from './Warehouse'

interface StoryProps {
  view: OrderView
  modalOpen: boolean
  showProducts: (filter: 'all' | 'matched') => void
  open: (target: Item | 'choose' | 'approve' | 'schedule' | 'payer') => void
}

const Timeline = memo(function Timeline({ view }: { view: OrderView }) {
  const keys = stageKeys(view)
  const active = keys.indexOf(view.stage)
  const steps = progressSteps(view)
  return (
    <ol className="steps" aria-label="Обработка заявки">
      {keys.map((key, index) => {
        const done = index < active
        const now = index === active
        const step = steps[key]
        return (
          <li
            key={key}
            className={done ? 'done' : now ? 'current' : 'next'}
            aria-current={now ? 'step' : undefined}
          >
            <span className="step-dot" aria-hidden="true">
              {done || (now && key === 'approved') ? (
                <Check size={14} strokeWidth={3} />
              ) : now ? null : (
                index + 1
              )}
            </span>
            {now ? (
              <div className="now" aria-live="polite">
                <span>Текущий статус</span>
                <h2>{step.title}</h2>
                <p>{step.detail}</p>
              </div>
            ) : (
              <span className="step-name">{done ? step.completed : step.upcoming}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
})

function Player({ slides, player }: { slides: Chapter[]; player: ReturnType<typeof usePlayback> }) {
  const { position, playing, select, toggle, move, scrub, snap } = player
  const index = Math.round(position)
  const end = slides.length - 1
  const playLabel = playing ? 'Пауза' : position === end ? 'Посмотреть сначала' : 'Воспроизвести обзор заявки'
  const editing = useRef(false)
  function key(event: KeyboardEvent<HTMLInputElement>) {
    const keys: Record<string, () => void> = {
      Home: () => select(0),
      End: () => select(end),
      ArrowLeft: () => move(-1),
      ArrowDown: () => move(-1),
      PageDown: () => move(-1),
      ArrowRight: () => move(1),
      ArrowUp: () => move(1),
      PageUp: () => move(1),
      ' ': toggle,
    }
    const change = keys[event.key]
    if (change) {
      event.preventDefault()
      change()
    }
  }
  function finish() {
    if (!editing.current) return
    editing.current = false
    snap()
  }

  return (
    <div className="player" role="group" aria-label="Обзор заявки">
      <button className="play" aria-label={playLabel} title={playLabel} onClick={toggle}>
        {playing ? (
          <Pause size={15} fill="currentColor" />
        ) : position === end ? (
          <RotateCcw size={17} />
        ) : (
          <Play size={15} fill="currentColor" />
        )}
      </button>
      <div className="seek" style={{ '--progress': (position / end) * 100 + '%' } as CSSProperties}>
        <div className="track">
          <div className="rail" aria-hidden="true">
            {slides.map(({ label }, i) => (
              <i key={label} style={{ left: (i / end) * 100 + '%' }} data-past={position >= i} />
            ))}
          </div>
          <input
            type="range"
            min="0"
            max={end}
            step="0.001"
            value={position}
            aria-label="Обзор заявки"
            aria-valuetext={index + 1 + ' из ' + slides.length + '. ' + slides[index].label}
            onPointerDown={(e) => {
              editing.current = true
              e.currentTarget.setPointerCapture(e.pointerId)
              player.stop()
            }}
            onChange={(e) => {
              const next = e.currentTarget.valueAsNumber
              if (editing.current) scrub(next)
              else select(Math.round(next))
            }}
            onPointerUp={finish}
            onPointerCancel={finish}
            onLostPointerCapture={finish}
            onBlur={finish}
            onKeyDown={key}
          />
        </div>
        <div className="chapter-labels">
          {slides.map(({ label }, i) => (
            <button
              key={label}
              aria-current={index === i ? 'true' : undefined}
              style={{ left: (i / end) * 100 + '%' }}
              onClick={() => select(i)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="skip">
        <button onClick={() => move(-1)} disabled={position === 0} aria-label="Предыдущий кадр" title="Назад">
          <ChevronLeft size={20} />
        </button>
        <button onClick={() => move(1)} disabled={position === end} aria-label="Следующий кадр" title="Далее">
          <ChevronRight size={20} />
        </button>
      </div>
    </div>
  )
}

function allowMotion() {
  try {
    const saved = localStorage.getItem('snab.motion')
    if (saved) return saved === 'on'
  } catch {
    /* Хранилище отключено */
  }
  return !matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function OrderStory({ view, modalOpen, open, showProducts }: StoryProps) {
  const host = useRef<HTMLElement>(null)
  const slides = useMemo(() => chapters(view), [view])
  const [motion, setMotion] = useState(allowMotion)
  const [expanded, setExpanded] = useState(false)
  const [canExpand, setCanExpand] = useState(document.fullscreenEnabled)
  const player = usePlayback(motion, view.revision, modalOpen)
  const current = slides[Math.round(player.position)]
  const info = useMemo(() => progressSteps(view)[view.stage], [view])
  const decision = needsAnswer(view.stage)
  const showAction = !(view.choosing && current.action === 'choose')
  const { action, button } = current
  const motionLabel = motion ? 'Отключить анимацию' : 'Включить анимацию'
  const expandLabel = expanded ? 'Свернуть сцену' : 'Развернуть сцену'

  useEffect(() => {
    const sync = () => setExpanded(document.fullscreenElement === host.current)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  async function expand() {
    try {
      if (expanded) await document.exitFullscreen()
      else await host.current?.requestFullscreen()
    } catch {
      setCanExpand(false)
    }
  }
  function changeMotion() {
    try {
      localStorage.setItem('snab.motion', motion ? 'off' : 'on')
    } catch {
      /* Действует до обновления */
    }
    setMotion(!motion)
  }

  async function follow(next: Chapter['action'] | Item) {
    player.stop()
    if (document.fullscreenElement === host.current) await document.exitFullscreen()
    if (next === 'all' || next === 'matched') showProducts(next)
    else if (next === 'pending') {
      const pending = view.items.find((item) => item.status === 'pending')
      if (pending) open(pending)
    } else if (next !== 'invoice') open(next)
  }

  return (
    <section className="status" aria-label="Ход обработки" ref={host}>
      <div className="intro">
        <div className="page-title">
          <h1 tabIndex={-1}>Заявка №{view.number}</h1>
          <Copy label="Скопировать номер заявки" text={view.number} />
        </div>
        <Timeline view={view} />
        <div className="response">
          <span>{info.note}</span>
          {decision && (
            <button className="decision" onClick={() => follow(view.choosing ? 'choose' : 'approve')}>
              <ClipboardCheck size={17} />
              {view.choosing ? 'Выбрать товар' : 'Согласовать'}
            </button>
          )}
        </div>
      </div>
      <div className="scene-tools">
        <button
          className="motion"
          onClick={changeMotion}
          data-paused={!motion}
          aria-label={motionLabel}
          title={motionLabel}
        >
          <Orbit size={17} />
        </button>
        {(expanded || canExpand) && (
          <button className="expand" onClick={expand} aria-label={expandLabel} title={expandLabel}>
            {expanded ? <Minimize size={17} /> : <Maximize size={17} />}
          </button>
        )}
      </div>
      <Warehouse view={view} position={player.position} inspect={follow} />
      <div className="chapter" aria-live="polite" aria-atomic="true">
        <span>{current.caption}</span>
        {showAction &&
          (action === 'invoice' && view.invoice ? (
            <a
              className="story-link"
              href={view.invoice.url}
              download={view.invoice.filename}
              onClick={player.stop}
            >
              <Download size={16} />
              {button}
            </a>
          ) : (
            <button
              className={action === 'all' ? 'story-link to-goods' : 'story-link'}
              onClick={() => follow(action)}
            >
              {action === 'schedule' ? (
                <Truck size={16} />
              ) : action === 'all' || action === 'matched' ? (
                <ArrowDown size={16} />
              ) : (
                <ArrowUpRight size={16} />
              )}
              {button}
            </button>
          ))}
      </div>
      <Player slides={slides} player={player} />
    </section>
  )
}
