import { createRoot } from 'react-dom/client'
import { Router } from 'wouter'
import { useHashLocation } from 'wouter/use-hash-location'
import { App } from './app/App'
import './styles/tailwind.css'

createRoot(document.getElementById('root')!).render(
  <Router hook={useHashLocation}>
    <App />
  </Router>,
)
