import { useEffect, useRef, useState } from 'react'

// ─────────────────────────────────────────────
//  Penalty shootout mini-game.
//  You choose Left / Center / Right. The keeper dives in a random direction.
//  Same direction = saved. Different direction = GOAL. 5 penalties per game.
// ─────────────────────────────────────────────

const W = 240
const H = 150
const POST_L = 46
const POST_R = 194
const BAR = 34
const LINE = 100 // goal line (ground level of the goal)
const SPOT = { x: 120, y: 134 }
const KICKS = 5
const SHOT_FRAMES = 34
const RESULT_FRAMES = 95

const DIRS = ['left', 'center', 'right']
const BALL_TARGET = {
  left: { x: 68, y: 62 },
  center: { x: 120, y: 56 },
  right: { x: 172, y: 62 },
}
const KEEPER_TARGET = {
  left: { x: 74, y: 76 },
  center: { x: 120, y: LINE - 22 },
  right: { x: 166, y: 76 },
}

// fixed scene colors (the game is its own little stadium)
const C = {
  stands: '#0a1428',
  board: '#0e1a30',
  grassA: '#1d6b45',
  grassB: '#217a4f',
  chalk: '#f1f5ff',
  net: 'rgba(241,245,255,0.22)',
  netBg: 'rgba(4,10,22,0.55)',
  jersey: '#fb7185',
  shorts: '#1e293b',
  skin: '#e0a47a',
  hair: '#241a14',
  gloves: '#facc15',
  crowd: ['#38bdf8', '#fb7185', '#e8f0ff', '#8396b8', '#facc15'],
  hover: 'rgba(56,189,248,0.18)',
  hoverLine: 'rgba(56,189,248,0.7)',
}

const lerp = (a, b, p) => a + (b - a) * p
const easeOut = (p) => 1 - (1 - p) * (1 - p)
const clamp01 = (v) => Math.min(1, Math.max(0, v))

// deterministic "random" crowd so it does not flicker
const CROWD = Array.from({ length: 260 }, (_, i) => ({
  x: (i * 53) % W,
  y: 4 + ((i * 29) % 76),
  c: C.crowd[(i * 7) % C.crowd.length],
}))

function resultMessage(goals) {
  if (goals === 5) return `Perfect! ${goals} out of ${KICKS}. You're a legend.`
  if (goals >= 4) return `Great shooting! ${goals} out of ${KICKS}.`
  if (goals >= 3) return `You win the shootout, ${goals} out of ${KICKS}.`
  return `The keeper wins this time, ${goals} out of ${KICKS}. Try again?`
}

export default function PenaltyGame() {
  const canvasRef = useRef(null)
  const g = useRef({
    phase: 'aim', // aim | shot | result | over
    t: 0,
    frame: 0,
    shotDir: null,
    keeperDir: null,
    saved: false,
    deflect: 1,
    hover: null,
    results: [],
  })
  const [phase, setPhase] = useState('aim')
  const [results, setResults] = useState([])
  const [message, setMessage] = useState('Pick a corner and take your shot.')

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const s = g.current
    let raf

    const rect = (x, y, w, h, col) => {
      ctx.fillStyle = col
      ctx.fillRect(Math.round(x), Math.round(y), w, h)
    }

    const drawBackground = () => {
      rect(0, 0, W, LINE, C.stands)
      ctx.globalAlpha = 0.55
      for (const p of CROWD) rect(p.x, p.y, 2, 2, p.c)
      ctx.globalAlpha = 1
      // advertising boards
      rect(0, 84, W, 16, C.board)
      for (let x = 4; x < W; x += 40) {
        rect(x, 89, 22, 2, '#38bdf8')
        rect(x + 4, 93, 14, 2, '#8396b8')
      }
      // grass stripes
      for (let y = LINE; y < H; y += 8) rect(0, y, W, 8, (y / 8) % 2 ? C.grassA : C.grassB)
      // pitch lines
      rect(0, LINE, W, 1, C.chalk)
      ctx.strokeStyle = C.chalk
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(POST_L - 18, LINE + 0.5)
      ctx.lineTo(POST_L - 26, LINE + 12.5)
      ctx.lineTo(POST_R + 26, LINE + 12.5)
      ctx.lineTo(POST_R + 18, LINE + 0.5)
      ctx.stroke()
      rect(SPOT.x - 1, SPOT.y + 3, 3, 2, C.chalk)
    }

    const drawGoal = () => {
      rect(POST_L, BAR, POST_R - POST_L, LINE - BAR, C.netBg)
      ctx.fillStyle = C.net
      for (let x = POST_L + 6; x < POST_R; x += 6) ctx.fillRect(x, BAR, 1, LINE - BAR)
      for (let y = BAR + 6; y < LINE; y += 6) ctx.fillRect(POST_L, y, POST_R - POST_L, 1)
      // hover highlight on a third of the goal
      if (s.phase === 'aim' && s.hover) {
        const third = (POST_R - POST_L) / 3
        const i = DIRS.indexOf(s.hover)
        const x = POST_L + third * i
        rect(x, BAR, third, LINE - BAR, C.hover)
        ctx.strokeStyle = C.hoverLine
        ctx.strokeRect(Math.round(x) + 0.5, BAR + 0.5, Math.round(third) - 1, LINE - BAR - 1)
      }
      // posts and crossbar
      rect(POST_L - 3, BAR - 3, 3, LINE - BAR + 3, C.chalk)
      rect(POST_R, BAR - 3, 3, LINE - BAR + 3, C.chalk)
      rect(POST_L - 3, BAR - 3, POST_R - POST_L + 6, 3, C.chalk)
    }

    const drawKeeper = () => {
      const dir = s.keeperDir
      let p = 0
      if (s.phase === 'shot') p = clamp01((s.t - 5) / 16)
      if (s.phase === 'result' || s.phase === 'over') p = dir ? 1 : 0
      const sway = s.phase === 'aim' ? Math.round(Math.sin(s.frame / 18) * 4) : 0

      // standing / center jump
      if (!dir || dir === 'center' || p < 0.2) {
        const x = 120 + sway
        const lift = dir === 'center' ? Math.round(easeOut(p) * 12) : 0
        const b = LINE - lift
        const armsUp = dir === 'center' && p > 0.2
        rect(x - 5, b - 12, 3, 12, C.skin)
        rect(x + 2, b - 12, 3, 12, C.skin)
        rect(x - 6, b - 2, 4, 2, C.shorts)
        rect(x + 2, b - 2, 4, 2, C.shorts)
        rect(x - 6, b - 18, 12, 6, C.shorts)
        rect(x - 7, b - 32, 14, 14, C.jersey)
        rect(x - 4, b - 40, 8, 8, C.skin)
        rect(x - 4, b - 41, 8, 3, C.hair)
        if (armsUp) {
          rect(x - 11, b - 46, 4, 16, C.jersey)
          rect(x + 7, b - 46, 4, 16, C.jersey)
          rect(x - 12, b - 50, 5, 5, C.gloves)
          rect(x + 7, b - 50, 5, 5, C.gloves)
        } else {
          rect(x - 12, b - 30, 5, 10, C.jersey)
          rect(x + 7, b - 30, 5, 10, C.jersey)
          rect(x - 13, b - 21, 5, 5, C.gloves)
          rect(x + 8, b - 21, 5, 5, C.gloves)
        }
        return
      }

      // diving sideways
      const tgt = KEEPER_TARGET[dir]
      const e = easeOut(p)
      const cx = lerp(120, tgt.x, e)
      const cy = lerp(LINE - 24, tgt.y, e)
      const sgn = dir === 'left' ? -1 : 1
      // place a part at offset o (along the dive direction) with width w
      const part = (o, dy, w, h, col) => rect(sgn > 0 ? cx + o : cx - o - w, cy + dy, w, h, col)
      part(-24, -1, 12, 3, C.skin) // legs
      part(-24, 3, 12, 3, C.skin)
      part(-28, -1, 4, 3, C.shorts) // boots
      part(-28, 3, 4, 3, C.shorts)
      part(-12, -3, 8, 10, C.shorts)
      part(-4, -4, 16, 12, C.jersey)
      part(12, -3, 8, 8, C.skin) // head
      part(12, -4, 8, 3, C.hair)
      part(20, -6, 10, 3, C.jersey) // arms reaching
      part(20, 5, 10, 3, C.jersey)
      part(30, -7, 5, 5, C.gloves)
      part(30, 4, 5, 5, C.gloves)
    }

    const ballPos = () => {
      if (s.phase === 'aim' || (s.phase === 'over' && !s.shotDir)) return { x: SPOT.x, y: SPOT.y, r: 4.5 }
      const tgt = BALL_TARGET[s.shotDir]
      if (s.phase === 'shot') {
        const p = easeOut(clamp01(s.t / SHOT_FRAMES))
        // little arc upward on the way
        return {
          x: lerp(SPOT.x, tgt.x, p),
          y: lerp(SPOT.y, tgt.y, p) - Math.sin(p * Math.PI) * 6,
          r: lerp(4.5, 2.6, p),
        }
      }
      if (!s.saved) {
        // in the net: drops to the ground
        return { x: tgt.x, y: Math.min(LINE - 3, tgt.y + s.t * s.t * 0.02), r: 2.6 }
      }
      // saved: deflects out and back toward the viewer
      return { x: tgt.x + s.deflect * s.t * 1.3, y: tgt.y + s.t * 1.1, r: Math.min(4.5, 2.6 + s.t * 0.03) }
    }

    const drawBall = (b) => {
      if (b.y > H + 10 || b.x < -10 || b.x > W + 10) return
      if (b.y > LINE) {
        // shadow on the grass
        ctx.fillStyle = 'rgba(0,0,0,0.3)'
        ctx.beginPath()
        ctx.ellipse(b.x, b.y + b.r, b.r, b.r * 0.4, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = C.chalk
      ctx.beginPath()
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(Math.round(b.x - 1), Math.round(b.y - 1), 2, 2)
    }

    const draw = () => {
      drawBackground()
      drawGoal()
      const b = ballPos()
      const ballInNet = (s.phase === 'result' || s.phase === 'over') && s.shotDir && !s.saved
      if (ballInNet) drawBall(b)
      drawKeeper()
      if (!ballInNet) drawBall(b)
    }

    const loop = () => {
      s.frame += 1
      if (s.phase === 'shot') {
        s.t += 1
        if (s.t >= SHOT_FRAMES) {
          s.saved = s.keeperDir === s.shotDir
          s.deflect = s.shotDir === 'left' ? -1 : s.shotDir === 'right' ? 1 : s.frame % 2 ? 1 : -1
          s.results = [...s.results, s.saved ? 'save' : 'goal']
          setResults(s.results)
          setMessage(
            s.saved
              ? `Saved! The keeper guessed ${s.keeperDir}.`
              : `GOAL! The keeper went ${s.keeperDir}.`,
          )
          s.phase = 'result'
          s.t = 0
        }
      } else if (s.phase === 'result') {
        s.t += 1
        if (s.t >= RESULT_FRAMES) {
          if (s.results.length >= KICKS) {
            s.phase = 'over'
            setPhase('over')
            setMessage(resultMessage(s.results.filter((r) => r === 'goal').length))
          } else {
            s.phase = 'aim'
            s.shotDir = null
            s.keeperDir = null
            setPhase('aim')
            setMessage(`Penalty ${s.results.length + 1} of ${KICKS}. Pick a corner.`)
          }
        }
      }
      draw()
      raf = requestAnimationFrame(loop)
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  const shoot = (dir) => {
    const s = g.current
    if (s.phase !== 'aim') return
    s.shotDir = dir
    s.keeperDir = DIRS[Math.floor(Math.random() * DIRS.length)]
    s.phase = 'shot'
    s.t = 0
    s.hover = null
    setPhase('shot')
    setMessage('...')
  }

  const restart = () => {
    const s = g.current
    Object.assign(s, { phase: 'aim', t: 0, shotDir: null, keeperDir: null, saved: false, results: [] })
    setResults([])
    setPhase('aim')
    setMessage('New shootout. Pick a corner.')
  }

  const dirFromEvent = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    if (x < POST_L + (POST_R - POST_L) / 3) return 'left'
    if (x < POST_L + ((POST_R - POST_L) * 2) / 3) return 'center'
    return 'right'
  }

  const onKey = (e) => {
    const map = { ArrowLeft: 'left', ArrowUp: 'center', ArrowRight: 'right' }
    if (map[e.key]) {
      e.preventDefault()
      shoot(map[e.key])
    }
  }

  const goals = results.filter((r) => r === 'goal').length
  const busy = phase !== 'aim'

  return (
    <figure className="game card">
      <div className="game-head">
        <div>
          <div className="game-title">Penalty Shootout</div>
          <div className="game-sub">A little break from the résumé</div>
        </div>
        <div className="game-score" aria-label={`Score: ${goals} goals from ${results.length} penalties`}>
          <ol className="dots">
            {Array.from({ length: KICKS }, (_, i) => (
              <li key={i} className={results[i] ?? 'pending'} />
            ))}
          </ol>
          <b>
            {goals}/{KICKS}
          </b>
        </div>
      </div>

      <div className="game-screen">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          tabIndex={0}
          aria-label="Penalty game. Click the left, center or right part of the goal, or use the arrow keys."
          onPointerDown={(e) => shoot(dirFromEvent(e))}
          onPointerMove={(e) => (g.current.hover = dirFromEvent(e))}
          onPointerLeave={() => (g.current.hover = null)}
          onKeyDown={onKey}
        />
        <div className="game-msg" aria-live="polite">
          {message}
        </div>
      </div>

      {phase === 'over' ? (
        <button type="button" className="btn btn-primary game-again" onClick={restart}>
          Play again
        </button>
      ) : (
        <div className="game-controls" role="group" aria-label="Choose where to shoot">
          <button type="button" className="btn btn-soft" disabled={busy} onClick={() => shoot('left')}>
            ← Left
          </button>
          <button type="button" className="btn btn-soft" disabled={busy} onClick={() => shoot('center')}>
            ↑ Center
          </button>
          <button type="button" className="btn btn-soft" disabled={busy} onClick={() => shoot('right')}>
            Right →
          </button>
        </div>
      )}
    </figure>
  )
}
