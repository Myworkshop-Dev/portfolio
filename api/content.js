// ─────────────────────────────────────────────
//  Vercel serverless function: POST /api/content
//
//  { action: 'verify', password }           → checks the password
//  { action: 'save', password, content }    → saves content to GitHub (src/data/content.json),
//                                             which makes Vercel redeploy the site (~1 minute)
//
//  Required environment variables (set them in Vercel → Project → Settings → Environment Variables):
//    ADMIN_PASSWORD   the update-board password
//    GITHUB_TOKEN     a fine-grained GitHub token with "Contents: Read and write" on the portfolio repo
//  Optional: GITHUB_OWNER (default Myworkshop-Dev), GITHUB_REPO (default portfolio), GITHUB_BRANCH (default main)
// ─────────────────────────────────────────────
import { checkPassword, validateContent } from './_shared.js'

const FILE_PATH = 'src/data/content.json'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { action, password, content } = req.body ?? {}

  const auth = await checkPassword(password, process.env.ADMIN_PASSWORD)
  if (!auth.ok) return res.status(auth.status).json({ error: auth.error })

  if (action === 'verify') return res.status(200).json({ ok: true })
  if (action !== 'save') return res.status(400).json({ error: 'Unknown action' })

  const problem = validateContent(content)
  if (problem) return res.status(400).json({ error: problem })

  const token = process.env.GITHUB_TOKEN
  if (!token) return res.status(500).json({ error: 'GITHUB_TOKEN is not set on the server.' })

  const owner = process.env.GITHUB_OWNER || 'Myworkshop-Dev'
  const repo = process.env.GITHUB_REPO || 'portfolio'
  const branch = process.env.GITHUB_BRANCH || 'main'
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${FILE_PATH}`
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'portfolio-editor',
  }

  try {
    const current = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, { headers })
    if (!current.ok) {
      return res.status(502).json({ error: `Could not read the file on GitHub (status ${current.status}).` })
    }
    const { sha } = await current.json()

    const body = {
      message: 'Update portfolio content from the site editor',
      content: Buffer.from(JSON.stringify(content, null, 2) + '\n', 'utf8').toString('base64'),
      sha,
      branch,
    }
    const saved = await fetch(url, { method: 'PUT', headers, body: JSON.stringify(body) })
    if (!saved.ok) {
      return res.status(502).json({ error: `GitHub refused the update (status ${saved.status}).` })
    }
    return res.status(200).json({ ok: true })
  } catch {
    return res.status(502).json({ error: 'Could not reach GitHub. Try again in a moment.' })
  }
}
