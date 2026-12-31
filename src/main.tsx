import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Router } from 'wouter'
import { useHashLocation } from 'wouter/use-hash-location'
import { App } from './app/App'
import { PwaUpdate } from './app/PwaUpdate'
import { ErrorBoundary } from './components/ErrorBoundary'
import './styles/tailwind.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Router hook={useHashLocation}>
        <App />
        <PwaUpdate />
      </Router>
    </ErrorBoundary>
  </StrictMode>,
)
