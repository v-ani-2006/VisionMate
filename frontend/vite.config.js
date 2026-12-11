import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// VisionMate Vite configuration
// Frontend: port 5174 (strictly as specified by user)
// Backend API: port 8001
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: true,  // NEVER switch to another port - fail instead
    host: 'localhost',
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8001',
        changeOrigin: true,
        ws: true,  // also proxy WebSocket
      }
    }
  },
  preview: {
    port: 5174,
    strictPort: true,
  }
})
