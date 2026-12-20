import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import icon from './mark.svg?inline'
import './styles.css'
import './warehouse.css'
import './account.css'

document.querySelector<HTMLLinkElement>('link[rel="icon"]')!.href = icon
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
