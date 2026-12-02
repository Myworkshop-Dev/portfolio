import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1', // so http://localhost:5173 and http://127.0.0.1:5173 both work in every browser
    port: 5173,
    open: true, // open the browser automatically
  },
})
