import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// WhatsApp e Facebook só mostram a prévia com endereço absoluto em og:image.
// Vem de VITE_SITE_URL; sem ela, do endereço do Cloudflare Pages (nome do projeto no wrangler.toml).
const enderecoDoSite = (modo: string) => {
  const env = loadEnv(modo, process.cwd(), '')
  if (env.VITE_SITE_URL) return env.VITE_SITE_URL.replace(/\/+$/, '')
  const nome = readFileSync('wrangler.toml', 'utf8').match(/^name\s*=\s*"([^"]+)"/m)?.[1]
  return nome ? `https://${nome}.pages.dev` : ''
}

const urlDoSite = (modo: string): Plugin => ({
  name: 'url-do-site',
  transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', enderecoDoSite(modo)),
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), urlDoSite(mode)],
}))
