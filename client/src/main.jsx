import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import {BrowserRouter} from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { wakeServer } from './api/wake'

// start waking the server (free hosting sleeps when idle) before anyone clicks anything
wakeServer()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
        <App />
    </BrowserRouter>
    
  </StrictMode>,
)
