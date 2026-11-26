import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './', // chemins relatifs : déployable tel quel sur n'importe quel hébergement statique
  plugins: [react(), tailwindcss()],
})
