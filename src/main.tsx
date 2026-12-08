import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import "./ui/fonts";
import { applySavedTheme } from "./ui/theme";
import './index.css'
import App from './App.tsx'

// Before the first paint, so the app never flashes the wrong theme.
applySavedTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
