// First: it takes the launch action out of the address before the router reads it
import '@/lib/launch'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { NuqsAdapter } from 'nuqs/adapters/react-router'
import App from './App.jsx'
import { registerServiceWorker } from '@/lib/serviceWorker'
import { watchInstall } from '@/lib/install'
// Self-hosted fonts (previously Google Fonts): same-origin, no render-blocking
// third-party stylesheet. Each file carries unicode-range subsets, so browsers
// only download the scripts a page actually uses.
import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource-variable/public-sans'
import './index.css'

watchInstall()
registerServiceWorker()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <NuqsAdapter>
        <App />
      </NuqsAdapter>
    </BrowserRouter>
  </StrictMode>,
)
