import { createRoot } from 'react-dom/client'
import '@fontsource/cormorant-garamond/400.css'
import '@fontsource/cormorant-garamond/500.css'
import '@fontsource-variable/inter'
import './styles.css'
import { state } from './lib/journey'

state.mobile = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches
state.touch = window.matchMedia('(hover: none), (pointer: coarse)').matches
// QA hook: ?p=0.5 locks the journey at that progress
const qp = new URLSearchParams(location.search).get('p')
if (qp !== null) { state.lock = true; state.progress = state.p = +qp }
window.__flight = state
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
window.scrollTo(0, 0)

// the director simulates the flight at import time; load after the flag is set
import('./App').then(({ default: App }) => createRoot(document.getElementById('root')).render(<App />))
