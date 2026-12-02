import { useEffect, useId, useRef, useState } from 'react'
import './admin.css'

// ─────────────────────────────────────────────
//  Hidden update board.
//  Opened by clicking the © symbol in the footer. A one-time code is emailed to the owner;
//  the code is checked on the server (see api/_shared.js).
// ─────────────────────────────────────────────

async function callContentApi(payload) {
  try {
    const r = await fetch('/api/content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    let data = {}
    try {
      data = await r.json()
    } catch {
      /* empty response */
    }
    return { ok: r.ok, status: r.status, ...data }
  } catch {
    return { ok: false, status: 0, error: 'Could not reach the server. Check your internet connection.' }
  }
}

function useEscape(onEscape) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onEscape()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onEscape])
}

function useLockScroll() {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])
}

/* ───────── email code login ───────── */

function useNow(active) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [active])
  return now
}

const MAX_TRIES = 5

export function CodeDialog({ onSuccess, onClose }) {
  const [phase, setPhase] = useState('sending') // sending | enter | checking | failed
  const [ticket, setTicket] = useState(null) // { expires, ticket, sentTo }
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [wrong, setWrong] = useState(0) // wrong tries for the current code
  const started = useRef(false)
  const inputRef = useRef(null)
  const now = useNow(phase === 'enter')

  useEffect(() => {
    if (phase === 'enter') inputRef.current?.focus()
  }, [phase, wrong])
  useEscape(onClose)
  useLockScroll()

  const requestCode = async () => {
    setPhase('sending')
    setCode('')
    setError('')
    setWrong(0)
    const result = await callContentApi({ action: 'send-code' })
    if (result.ok) {
      setTicket({ expires: result.expires, ticket: result.ticket, sentTo: result.sentTo })
      setPhase('enter')
    } else {
      setError(
        result.status === 0 || result.status === 404
          ? 'The server is not running. On your computer, start it with "npm run dev" in the terminal.'
          : result.error || 'Could not send the code.',
      )
      setPhase('failed')
    }
  }

  useEffect(() => {
    // send one code when the box opens (guard against React dev double-run)
    if (started.current) return
    started.current = true
    requestCode()
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    if (code.length !== 6 || phase !== 'enter') return
    setPhase('checking')
    const result = await callContentApi({ action: 'verify', code, expires: ticket.expires, ticket: ticket.ticket })
    if (result.ok) return onSuccess(result.session)
    if (result.status === 0 || result.status === 404) {
      setError('The server is not running. On your computer, start it with "npm run dev" in the terminal.')
      return setPhase('failed')
    }
    const tries = wrong + 1
    if (tries >= MAX_TRIES) return onClose() // too many wrong tries: close the box
    setWrong(tries)
    setCode('')
    setPhase('enter')
  }

  const left = ticket ? Math.max(0, Math.ceil((ticket.expires - now) / 1000)) : 0
  const expired = phase === 'enter' && left === 0
  const mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`

  return (
    <div className="admin-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="pw-box" onSubmit={submit} role="dialog" aria-modal="true" aria-label="Verification code">
        {phase === 'sending' && <p className="pw-note">Sending a code to your email…</p>}

        {phase === 'failed' && (
          <>
            <p className="pw-note error">{error}</p>
            <div className="pw-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Close
              </button>
              <button type="button" className="btn btn-primary" onClick={requestCode}>
                Try again
              </button>
            </div>
          </>
        )}

        {(phase === 'enter' || phase === 'checking') && (
          <>
            <label htmlFor="admin-code">Code sent to {ticket.sentTo}</label>
            <input
              id="admin-code"
              ref={inputRef}
              className="code-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              autoFocus
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              disabled={phase === 'checking' || expired}
            />
            {wrong > 0 && !expired && (
              <p className="pw-note error" role="alert">
                Wrong code, try again. {MAX_TRIES - wrong} {MAX_TRIES - wrong === 1 ? 'try' : 'tries'} left.
              </p>
            )}
            <p className={`pw-note${expired ? ' error' : ''}`}>
              {expired ? 'This code has expired.' : `Expires in ${mmss}`}
              {' · '}
              <button type="button" className="link-btn" onClick={requestCode} disabled={phase === 'checking'}>
                Send a new code
              </button>
            </p>
            <div className="pw-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={code.length !== 6 || phase === 'checking' || expired}>
                {phase === 'checking' ? 'Checking…' : 'Enter'}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  )
}

/* ───────── content ⇄ form ───────── */

const joinList = (a) => (a ?? []).join(', ')
const splitList = (s) =>
  s
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
const splitLines = (s) =>
  s
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean)
const splitParas = (s) =>
  s
    .split(/\n\s*\n/)
    .map((t) => t.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)

function toForm(c) {
  const p = c.profile
  return {
    profile: {
      fullName: p.fullName ?? '',
      firstName: p.firstName ?? '',
      lastName: p.lastName ?? '',
      title: p.title ?? '',
      tagline: p.tagline ?? '',
      heroTech: joinList(p.heroTech),
      bio: (p.bio ?? []).join('\n\n'),
      stats: (p.stats ?? []).map((s) => ({ value: s.value ?? '', label: s.label ?? '' })),
      hobbies: joinList(p.hobbies),
      email: p.email ?? '',
      linkedin: p.linkedin ?? '',
      github: p.github ?? '',
    },
    skills: c.skills.map((g) => ({ category: g.category ?? '', items: joinList(g.items) })),
    experience: c.experience.map((j) => ({
      role: j.role ?? '',
      company: j.company ?? '',
      start: j.start ?? '',
      end: j.end ?? '',
      highlights: (j.highlights ?? []).join('\n'),
    })),
    projects: c.projects.map((pr) => ({
      title: pr.title ?? '',
      description: pr.description ?? '',
      tags: joinList(pr.tags),
      image: pr.image ?? '',
      link: pr.link ?? '',
      code: pr.code ?? '',
    })),
    education: c.education.map((e) => ({
      degree: e.degree ?? '',
      school: e.school ?? '',
      location: e.location ?? '',
      start: e.start ?? '',
      end: e.end ?? '',
    })),
  }
}

function fromForm(f) {
  const t = (s) => s.trim()
  const p = f.profile
  return {
    profile: {
      fullName: t(p.fullName),
      firstName: t(p.firstName),
      lastName: t(p.lastName),
      title: t(p.title),
      tagline: t(p.tagline),
      heroTech: splitList(p.heroTech),
      bio: splitParas(p.bio),
      stats: p.stats.map((s) => ({ value: t(s.value), label: t(s.label) })).filter((s) => s.value || s.label),
      hobbies: splitList(p.hobbies),
      email: t(p.email),
      linkedin: t(p.linkedin),
      github: t(p.github),
    },
    skills: f.skills
      .map((g) => ({ category: t(g.category), items: splitList(g.items) }))
      .filter((g) => g.category || g.items.length),
    experience: f.experience
      .map((j) => ({
        role: t(j.role),
        company: t(j.company),
        start: t(j.start),
        end: t(j.end),
        highlights: splitLines(j.highlights),
      }))
      .filter((j) => j.role || j.company),
    projects: f.projects
      .map((pr) => ({
        title: t(pr.title),
        description: t(pr.description),
        tags: splitList(pr.tags),
        image: t(pr.image),
        link: t(pr.link),
        code: t(pr.code),
      }))
      .filter((pr) => pr.title),
    education: f.education
      .map((e) => ({
        school: t(e.school),
        location: t(e.location),
        degree: t(e.degree),
        start: t(e.start),
        end: t(e.end),
      }))
      .filter((e) => e.school || e.degree),
  }
}

/* ───────── small form parts ───────── */

function Field({ label, hint, value, onChange, multiline, rows = 3, wide }) {
  const id = useId()
  return (
    <div className={`field${wide || multiline ? ' wide' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} type="text" value={value} onChange={(e) => onChange(e.target.value)} />
      )}
      {hint && <small>{hint}</small>}
    </div>
  )
}

function ListEditor({ items, onChange, fields, blank, addLabel, titleOf }) {
  const set = (i, key, v) => onChange(items.map((it, j) => (j === i ? { ...it, [key]: v } : it)))
  const remove = (i) => onChange(items.filter((_, j) => j !== i))
  const move = (i, d) => {
    const next = [...items]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    onChange(next)
  }
  return (
    <div className="list-editor">
      {items.map((it, i) => (
        <div className="item card" key={i}>
          <div className="item-head">
            <strong>{titleOf(it) || 'New item'}</strong>
            <div className="item-tools">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                ↑
              </button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Move down">
                ↓
              </button>
              <button type="button" className="danger" onClick={() => remove(i)}>
                Delete
              </button>
            </div>
          </div>
          <div className="fields">
            {fields.map((f) => (
              <Field key={f.key} {...f} value={it[f.key]} onChange={(v) => set(i, f.key, v)} />
            ))}
          </div>
        </div>
      ))}
      <button type="button" className="btn btn-soft add-btn" onClick={() => onChange([...items, { ...blank }])}>
        + {addLabel}
      </button>
    </div>
  )
}

/* ───────── update board ───────── */

const TABS = ['Profile', 'Skills', 'Experience', 'Projects', 'Education']

export function UpdateBoard({ content, session, onSaved, onClose }) {
  const [form, setForm] = useState(() => toForm(content))
  const [tab, setTab] = useState('Profile')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEscape(onClose)
  useLockScroll()

  const setProfile = (key, v) => setForm((f) => ({ ...f, profile: { ...f.profile, [key]: v } }))
  const setList = (key) => (v) => setForm((f) => ({ ...f, [key]: v }))

  const save = async () => {
    const next = fromForm(form)
    if (!next.profile.firstName || !next.profile.lastName) {
      setTab('Profile')
      setError('First name and last name are required.')
      return
    }
    setBusy(true)
    setError('')
    const result = await callContentApi({ action: 'save', session, content: next })
    setBusy(false)
    if (result.ok) onSaved(next)
    else setError(result.error || 'Saving failed. Please try again.')
  }

  const p = form.profile

  return (
    <div className="admin-overlay">
      <div className="board" role="dialog" aria-modal="true" aria-labelledby="board-title">
        <header className="board-head">
          <h2 id="board-title">Update board</h2>
          <nav className="board-tabs" aria-label="Sections">
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                className={t === tab ? 'active' : ''}
                aria-pressed={t === tab}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </nav>
        </header>

        <div className="board-body">
          {tab === 'Profile' && (
            <div className="board-section">
              <div className="fields">
                <Field label="First name" value={p.firstName} onChange={(v) => setProfile('firstName', v)} />
                <Field label="Last name" value={p.lastName} onChange={(v) => setProfile('lastName', v)} />
                <Field label="Full name (footer)" value={p.fullName} onChange={(v) => setProfile('fullName', v)} wide />
                <Field label="Job title" value={p.title} onChange={(v) => setProfile('title', v)} wide />
                <Field label="Short intro (top of page)" value={p.tagline} onChange={(v) => setProfile('tagline', v)} multiline rows={2} />
                <Field
                  label="Main technologies (top of page)"
                  hint="Separate with commas"
                  value={p.heroTech}
                  onChange={(v) => setProfile('heroTech', v)}
                  wide
                />
                <Field
                  label="About me"
                  hint="Leave an empty line between paragraphs"
                  value={p.bio}
                  onChange={(v) => setProfile('bio', v)}
                  multiline
                  rows={7}
                />
                <Field label="Hobbies" hint="Separate with commas" value={p.hobbies} onChange={(v) => setProfile('hobbies', v)} wide />
                <Field label="Email" value={p.email} onChange={(v) => setProfile('email', v)} />
                <Field label="LinkedIn link" value={p.linkedin} onChange={(v) => setProfile('linkedin', v)} />
                <Field label="GitHub link" value={p.github} onChange={(v) => setProfile('github', v)} />
              </div>
              <h3>At a glance numbers</h3>
              <ListEditor
                items={p.stats}
                onChange={(v) => setProfile('stats', v)}
                fields={[
                  { key: 'value', label: 'Number', hint: 'e.g. 10+' },
                  { key: 'label', label: 'Label', hint: 'e.g. Years of experience' },
                ]}
                blank={{ value: '', label: '' }}
                addLabel="Add number"
                titleOf={(s) => [s.value, s.label].filter(Boolean).join(' · ')}
              />
            </div>
          )}

          {tab === 'Skills' && (
            <ListEditor
              items={form.skills}
              onChange={setList('skills')}
              fields={[
                { key: 'category', label: 'Group name', wide: true },
                { key: 'items', label: 'Skills', hint: 'Separate with commas', multiline: true, rows: 3 },
              ]}
              blank={{ category: '', items: '' }}
              addLabel="Add skill group"
              titleOf={(g) => g.category}
            />
          )}

          {tab === 'Experience' && (
            <ListEditor
              items={form.experience}
              onChange={setList('experience')}
              fields={[
                { key: 'role', label: 'Job title' },
                { key: 'company', label: 'Company' },
                { key: 'start', label: 'Start', hint: 'e.g. Sep 2022' },
                { key: 'end', label: 'End', hint: 'e.g. Present' },
                { key: 'highlights', label: 'What you did', hint: 'One point per line', multiline: true, rows: 5 },
              ]}
              blank={{ role: '', company: '', start: '', end: 'Present', highlights: '' }}
              addLabel="Add job"
              titleOf={(j) => [j.role, j.company].filter(Boolean).join(' @ ')}
            />
          )}

          {tab === 'Projects' && (
            <ListEditor
              items={form.projects}
              onChange={setList('projects')}
              fields={[
                { key: 'title', label: 'Project name', wide: true },
                { key: 'description', label: 'Description', multiline: true, rows: 3 },
                { key: 'tags', label: 'Technologies', hint: 'Separate with commas', wide: true },
                { key: 'link', label: 'Live demo link' },
                { key: 'code', label: 'Source code link' },
                { key: 'image', label: 'Image link (optional)', hint: 'A full https:// image address', wide: true },
              ]}
              blank={{ title: '', description: '', tags: '', image: '', link: '', code: '' }}
              addLabel="Add project"
              titleOf={(pr) => pr.title}
            />
          )}

          {tab === 'Education' && (
            <ListEditor
              items={form.education}
              onChange={setList('education')}
              fields={[
                { key: 'degree', label: 'Degree', wide: true },
                { key: 'school', label: 'School' },
                { key: 'location', label: 'Location' },
                { key: 'start', label: 'Start' },
                { key: 'end', label: 'End' },
              ]}
              blank={{ degree: '', school: '', location: '', start: '', end: '' }}
              addLabel="Add education"
              titleOf={(e) => e.degree || e.school}
            />
          )}
        </div>

        <footer className="board-foot">
          <p className="board-error" role="alert">
            {error}
          </p>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
            {busy ? 'Saving…' : 'Check'}
          </button>
        </footer>
      </div>
    </div>
  )
}
