import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './decoracao.css'
import './ritmo.css'
import './secoes.css'
import './cenas.css'
import './tema.css'
import './lib/rolagem'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
