import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'

// Home Stock only exists in the hosted (Grok Build) build. The GitHub Pages PWA
// keeps the pantry UI, and this branch is dropped from its bundle.
const HomeStockApp = import.meta.env.VITE_HOSTED === 'true' ? lazy(() => import('./homestock/HomeStockApp.tsx')) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {HomeStockApp ? (
      <Suspense fallback={null}>
        <HomeStockApp />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
  })
}
