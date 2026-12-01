import { createContext, useContext, useState, type ReactNode } from 'react';
import type { LangCode } from '../../shared/types';
import { DICT } from './lang';

export type Lang = LangCode;
const CODES: Lang[] = ['en', 'hi', 'or', 'mr', 'bn', 'ta'];

interface LangCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** translate an English phrase; {name} placeholders are filled from vars. Phrases not yet translated stay in English. */
  tr: (en: string, vars?: Record<string, string | number>) => string;
}

const fill = (s: string, vars?: Record<string, string | number>) => (vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? '')) : s);
let LANG: Lang = 'en';

export function tr(en: string, vars?: Record<string, string | number>): string {
  const row = DICT[en];
  const at = CODES.indexOf(LANG) - 1;
  return fill(at >= 0 && row?.[at] ? row[at] : en, vars);
}

const Ctx = createContext<LangCtx>({ lang: 'en', setLang: () => {}, tr });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const v = localStorage.getItem('oc-lang') as Lang;
      return CODES.includes(v) ? v : 'en';
    } catch {
      return 'en';
    }
  });
  const setLang = (l: Lang) => {
    setLangState(l);
    try { localStorage.setItem('oc-lang', l); } catch { /* ignore */ }
  };
  LANG = lang;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  return <Ctx.Provider value={{ lang, setLang, tr }}>{children}</Ctx.Provider>;
}

export const useT = () => useContext(Ctx);
