import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: '0.0.0.0',
    allowedHosts: ['80-66-89-208.nip.io', 'localhost', '127.0.0.1']
    // Блок proxy намеренно удален, так как мы ходим напрямую на localhost:3000
  }
})