// Shared logic for the update-board API.
// Used by the Vercel function (api/content.js) and by the local dev server (vite.config.js).
// Files starting with "_" in /api are not exposed as their own endpoints on Vercel.
//
// Login flow (no fixed password):
//   1. send-code → the server makes a random 6-digit code and emails it to ADMIN_EMAIL.
//                  The browser only receives a signed ticket (never the code itself).
//   2. verify    → the browser sends the typed code + ticket; the server checks the signature
//                  and expiry, then returns a signed session (valid 30 minutes).
//   3. save      → the browser sends the session + new content.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'

export const CODE_MINUTES = 5
const CODE_TTL = CODE_MINUTES * 60 * 1000
const SESSION_TTL = 30 * 60 * 1000

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sign = (secret, msg) => createHmac('sha256', secret).update(msg).digest('hex')
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a ?? ''))
  const y = Buffer.from(String(b ?? ''))
  return x.length === y.length && timingSafeEqual(x, y)
}

export function maskEmail(email) {
  const [user, domain] = email.split('@')
  return `${user.slice(0, 2)}•••@${domain}`
}

/**
 * @param body    parsed JSON request body
 * @param env     { AUTH_SECRET, ADMIN_EMAIL, ... }
 * @param io      { sendCode(email, code), saveContent(content) }
 * @returns       { status, data }
 */
export async function handleContentAction(body, env, io) {
  const secret = env.AUTH_SECRET
  const email = env.ADMIN_EMAIL
  if (!secret || secret.length < 16 || !email) {
    return { status: 500, data: { error: 'The server is missing AUTH_SECRET or ADMIN_EMAIL.' } }
  }
  const { action } = body ?? {}

  if (action === 'send-code') {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    const expires = Date.now() + CODE_TTL
    try {
      await io.sendCode(email, code)
    } catch {
      return { status: 502, data: { error: 'Could not send the email. Try again in a moment.' } }
    }
    return {
      status: 200,
      data: { expires, ticket: sign(secret, `code.${code}.${expires}`), sentTo: maskEmail(email) },
    }
  }

  if (action === 'verify') {
    const { code, expires, ticket } = body
    const valid =
      typeof code === 'string' &&
      /^\d{6}$/.test(code) &&
      typeof expires === 'number' &&
      Date.now() <= expires &&
      safeEqual(sign(secret, `code.${code}.${expires}`), ticket)
    if (!valid) {
      await sleep(800) // slow down guessing
      return { status: 401, data: { error: 'Wrong or expired code' } }
    }
    const sessionExpires = Date.now() + SESSION_TTL
    return {
      status: 200,
      data: { session: { expires: sessionExpires, sig: sign(secret, `session.${sessionExpires}`) } },
    }
  }

  if (action === 'save') {
    const s = body.session
    const valid =
      s && typeof s.expires === 'number' && Date.now() <= s.expires && safeEqual(sign(secret, `session.${s.expires}`), s.sig)
    if (!valid) {
      return { status: 401, data: { error: 'Your session expired. Close the board and request a new code.' } }
    }
    const problem = validateContent(body.content)
    if (problem) return { status: 400, data: { error: problem } }
    try {
      await io.saveContent(body.content)
    } catch (e) {
      return { status: 502, data: { error: e.message || 'Saving failed. Try again.' } }
    }
    return { status: 200, data: { ok: true } }
  }

  return { status: 400, data: { error: 'Unknown action' } }
}

/* ───────── email via Resend (https://resend.com) ───────── */

export async function sendCodeWithResend(env, to, code) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM || 'Portfolio <onboarding@resend.dev>',
      to: [to],
      subject: `Your portfolio code: ${code}`,
      text: `Your code to open the update board is ${code}.\n\nIt expires in ${CODE_MINUTES} minutes. If you did not request it, you can ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#111">
        <p>Your code to open the update board:</p>
        <p style="font-size:32px;font-weight:bold;letter-spacing:6px;margin:16px 0">${code}</p>
        <p style="color:#555">It expires in ${CODE_MINUTES} minutes. If you did not request it, you can ignore this email.</p>
      </div>`,
    }),
  })
  if (!res.ok) throw new Error(`Email service error ${res.status}`)
}

/* ───────── content validation ───────── */

const isStr = (v) => typeof v === 'string'
const isStrArr = (v) => Array.isArray(v) && v.every(isStr)
const isObjArr = (v, keys) =>
  Array.isArray(v) && v.every((o) => o && typeof o === 'object' && keys.every((k) => isStr(o[k])))

export function validateContent(c) {
  if (!c || typeof c !== 'object') return 'Content is missing.'
  if (JSON.stringify(c).length > 200_000) return 'Content is too large.'
  const p = c.profile
  if (!p || typeof p !== 'object') return 'Profile is missing.'
  for (const k of ['fullName', 'firstName', 'lastName', 'title', 'tagline', 'email', 'linkedin', 'github']) {
    if (!isStr(p[k])) return `Profile field "${k}" is invalid.`
  }
  if (!p.firstName.trim() || !p.lastName.trim()) return 'First and last name are required.'
  if (!isStrArr(p.heroTech) || !isStrArr(p.bio) || !isStrArr(p.hobbies)) return 'Profile lists are invalid.'
  if (!isObjArr(p.stats, ['value', 'label'])) return 'Stats are invalid.'
  if (!Array.isArray(c.skills) || !c.skills.every((g) => isStr(g?.category) && isStrArr(g?.items)))
    return 'Skills are invalid.'
  if (
    !isObjArr(c.experience, ['role', 'company', 'start', 'end']) ||
    !c.experience.every((j) => isStrArr(j.highlights))
  )
    return 'Experience is invalid.'
  if (
    !isObjArr(c.projects, ['title', 'description', 'image', 'link', 'code']) ||
    !c.projects.every((pr) => isStrArr(pr.tags))
  )
    return 'Projects are invalid.'
  if (!isObjArr(c.education, ['school', 'location', 'degree', 'start', 'end'])) return 'Education is invalid.'
  return null
}
