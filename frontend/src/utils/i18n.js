// The app's language ('en' or 'it'), chosen in Settings. App.jsx puts it in LanguageContext, so every screen
// can read it without passing it down. Each screen keeps its own texts: const TEXT = { en: {...}, it: {...} }
// and takes the right ones with useText(TEXT).
import { createContext, useContext } from 'react';

export const LanguageContext = createContext('en');

export const toLanguage = (value) => (value === 'it' ? 'it' : 'en');

export function useLanguage() {
  return useContext(LanguageContext);
}

export function useText(texts) {
  return texts[useContext(LanguageContext)];
}

// Locale for dates ("1 Nov" / "1 nov").
export const dateLocale = (lang) => (lang === 'it' ? 'it-IT' : 'en-GB');
