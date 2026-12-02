import { writeFile } from 'node:fs/promises'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { checkPassword, validateContent } from './api/_shared.js'

// During `npm run dev`, this stands in for the Vercel function in /api/content.js.
// It checks ADMIN_PASSWORD from .env.local and writes straight to src/data/content.json.
function localContentApi() {
  return {
    name: 'local-content-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '')
      server.middlewares.use('/api/content', async (req, res) => {
        const send = (status, data) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(data))
        }
        if (req.method !== 'POST') return send(405, { error: 'Method not allowed' })
        let raw = ''
        for await (const chunk of req) raw += chunk
        let body
        try {
          body = JSON.parse(raw || '{}')
        } catch {
          return send(400, { error: 'Invalid JSON' })
        }
        const auth = await checkPassword(body.password, env.ADMIN_PASSWORD)
        if (!auth.ok) return send(auth.status, { error: auth.error })
        if (body.action === 'verify') return send(200, { ok: true })
        if (body.action !== 'save') return send(400, { error: 'Unknown action' })
        const problem = validateContent(body.content)
        if (problem) return send(400, { error: problem })
        await writeFile('src/data/content.json', JSON.stringify(body.content, null, 2) + '\n', 'utf8')
        return send(200, { ok: true })
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), localContentApi()],
  server: {
    host: '127.0.0.1', // so http://localhost:5173 and http://127.0.0.1:5173 both work in every browser
    port: 5173,
    open: true, // open the browser automatically
  },
})
