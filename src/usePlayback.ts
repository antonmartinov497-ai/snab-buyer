import { useEffect, useRef, useState } from 'react'

const last = 3

// Координата ползунка совпадает с номером главы. Дробная часть задаёт позу внутри перехода.
export function usePlayback(motion: boolean, revision: number, modalOpen: boolean) {
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const current = useRef(0)
  const target = useRef(0)
  const raf = useRef(0)
  const delay = useRef(0)

  function setFrame(value: number) {
    current.current = value
    setPosition(value)
  }
  function stop() {
    cancelAnimationFrame(raf.current)
    clearTimeout(delay.current)
    setPlaying(false)
  }
  function runTo(index: number, auto: boolean) {
    const start = current.current
    const to = Math.max(0, Math.min(last, index))
    target.current = to
    // В обзоре нужно успеть проследить за каждой строкой счёта. Переход по клику короче.
    const distance = Math.abs(to - start)
    const duration = auto ? distance * (to === last ? 1850 : 2800) : Math.min(2300, distance * 1240)
    const begin = performance.now()
    function advance(now: number) {
      const t = !motion || duration < 12 ? 1 : Math.max(0, Math.min(1, (now - begin) / duration))
      const smooth = t * t * (3 - 2 * t)
      const progress = auto ? 0.55 * t + 0.45 * smooth : smooth
      setFrame(t === 1 ? to : start + (to - start) * progress)
      if (t < 1) raf.current = requestAnimationFrame(advance)
      else if (auto && to < last) delay.current = window.setTimeout(() => runTo(to + 1, true), 4250)
      else setPlaying(false)
    }
    advance(begin)
  }
  function select(index: number) {
    stop()
    runTo(index, false)
  }
  function move(direction: number) {
    select(Math.round(target.current) + direction)
  }
  function scrub(value: number) {
    stop()
    target.current = value
    setFrame(motion ? value : Math.round(value))
  }
  function snap() {
    select(Math.round(current.current))
  }
  function toggle() {
    stop()
    if (playing) {
      target.current = current.current
      return
    }
    setPlaying(true)
    if (current.current === last) setFrame(0)
    const next = Math.floor(current.current) + 1
    if (Number.isInteger(current.current)) {
      target.current = current.current
      delay.current = window.setTimeout(() => runTo(next, true), current.current === 0 ? 1050 : 1400)
    } else runTo(next, true)
  }
  useEffect(() => {
    stop()
    target.current = 0
    setFrame(0)
  }, [revision])
  useEffect(() => {
    if (modalOpen) stop()
  }, [modalOpen])
  useEffect(() => {
    snap()
    const hide = () => {
      if (document.hidden) stop()
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      clearTimeout(delay.current)
      cancelAnimationFrame(raf.current)
    }
  }, [motion])
  return { position, playing, select, toggle, move, scrub, snap, stop }
}
