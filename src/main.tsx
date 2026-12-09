import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import "./ui/fonts";
import { applySavedTheme } from "./ui/theme";
import './index.css'
import App from './App.tsx'
import { ReviewerApp } from "./features/review/ReviewerApp";
import { readShareLink } from "./features/review/secrets";

// Before the first paint, so the app never flashes the wrong theme.
applySavedTheme();

// A review link opens the reviewer's page instead of the writing app, so a
// reviewer never sees, or changes, any stories kept in their own browser.
const review = readShareLink(window.location.hash);

// A review link pasted into a tab that already has the app open.
window.addEventListener("hashchange", () => {
  if (readShareLink(window.location.hash) || review) window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {review ? <ReviewerApp id={review.id} linkKey={review.linkKey} /> : <App />}
  </StrictMode>,
)
