// ─────────────────────────────────────────────
//  Vercel serverless function: POST /api/content
//  Powers the hidden update board (see api/_shared.js for the login flow).
//
//  Environment variables (Vercel → Project → Settings → Environment Variables):
//    ADMIN_EMAIL      where login codes are sent (e.g. your Gmail)
//    AUTH_SECRET      a long random string used to sign codes and sessions
//    RESEND_API_KEY   API key from resend.com (sends the code email)
//    GITHUB_TOKEN     fine-grained GitHub token with "Contents: Read and write" on the portfolio repo
//  Optional: MAIL_FROM, GITHUB_OWNER (default Myworkshop-Dev), GITHUB_REPO (default portfolio),
//            GITHUB_BRANCH (default main)
// ─────────────────────────────────────────────
import { handleContentAction, sendCodeWithResend } from './_shared.js'

const FILE_PATH = 'src/data/content.json'

async function saveToGitHub(env, content) {
  if (!env.GITHUB_TOKEN) throw new Error('GITHUB_TOKEN is not set on the server.')
  const owner = env.GITHUB_OWNER || 'Myworkshop-Dev'
  const repo = env.GITHUB_REPO || 'portfolio'
  const branch = env.GITHUB_BRANCH || 'main'
  const url = `https://api.github.com/repos/${owner}/${repo}/contents/${FILE_PATH}`
  const headers = {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'portfolio-editor',
  }

  const current = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, { headers })
  if (!current.ok) throw new Error(`Could not read the file on GitHub (status ${current.status}).`)
  const { sha } = await current.json()

  const saved = await fetch(url, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      message: 'Update portfolio content from the site editor',
      content: Buffer.from(JSON.stringify(content, null, 2) + '\n', 'utf8').toString('base64'),
      sha,
      branch,
    }),
  })
  if (!saved.ok) throw new Error(`GitHub refused the update (status ${saved.status}).`)
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const env = process.env
  const { status, data } = await handleContentAction(req.body, env, {
    sendCode: (to, code) => {
      if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set.')
      return sendCodeWithResend(env, to, code)
    },
    saveContent: (content) => saveToGitHub(env, content),
  })
  return res.status(status).json(data)
}
