import '@fontsource-variable/fredoka'
import '@fontsource-variable/nunito'
import { StrictMode } from 'react'
import type { ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { isDevPreview } from './lib/devPreview.ts'
import { LEGACY_CALENDAR_ID, homeRedirect, keepPendingToken, parseRoute } from './lib/route.ts'
import { parseToken } from './lib/token.ts'
import { bootstrap } from './state/flow.ts'
import './styles/base.css'
import './styles/hud.css'
import './styles/panel.css'
import './styles/camera.css'
import './styles/interior.css'

async function start() {
  let Root: ComponentType = App
  if ((import.meta.env.DEV || import.meta.env.VITE_DEV_PREVIEW === 'true') && isDevPreview()) {
    const preview = await import('./dev/DevPreview.tsx')
    const { initializePreview } = await import('./dev/state.ts')
    initializePreview()
    Root = preview.default
  } else {
    // Gescannte QR-Codes (für alle Kalender gleich) landen im Kalender dieses Geräts.
    const url = new URL(window.location.href)
    const redirect = homeRedirect(url)
    if (redirect) window.history.replaceState(null, '', redirect)
    else if (url.pathname === '/' && url.searchParams.has('k')) {
      // Noch kein Kalender auf diesem Gerät: den Code merken, bis der eigene Link geöffnet wird.
      const token = parseToken(url.searchParams.get('k') ?? '')
      if (token) keepPendingToken(token)
      window.history.replaceState(null, '', token ? `/?gescannt=${token.day}` : '/')
    }

    const route = parseRoute(window.location.pathname)
    switch (route.page) {
      case 'calendar':
        bootstrap(route.id, route.id === LEGACY_CALENDAR_ID)
        break
      case 'create':
        Root = (await import('./setup/CreatePage.tsx')).default
        break
      case 'admin': {
        const { default: AdminPage } = await import('./setup/AdminPage.tsx')
        Root = () => <AdminPage id={route.id} />
        break
      }
      case 'print': {
        const { default: PrintSheet } = await import('./setup/PrintSheet.tsx')
        Root = () => <PrintSheet id={route.id} />
        break
      }
    }
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  )
}

void start()
