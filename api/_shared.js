// Shared helpers for the content API (used by the Vercel function and the local dev server).
// Files starting with "_" in /api are not exposed as their own endpoints on Vercel.
import { createHash, timingSafeEqual } from 'node:crypto'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const hash = (s) => createHash('sha256').update(String(s)).digest()

export async function checkPassword(given, expected) {
  if (!expected) return { ok: false, status: 500, error: 'ADMIN_PASSWORD is not set on the server.' }
  if (typeof given !== 'string' || !timingSafeEqual(hash(given), hash(expected))) {
    await sleep(800) // slow down guessing
    return { ok: false, status: 401, error: 'Wrong password' }
  }
  return { ok: true }
}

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
