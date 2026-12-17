import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { I18nProvider } from './lib/i18n'
import type { Language } from './lib/languages'
import { SessionProvider } from './lib/session'

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // We decide offline behaviour ourselves (IndexedDB fallbacks), so never pause on navigator.onLine.
      queries: { networkMode: 'always', retry: 1, refetchOnWindowFocus: false },
      mutations: { networkMode: 'always' },
    },
  })
}

export function AppProviders({ children, lang, client }: { children: ReactNode; lang?: Language; client?: QueryClient }) {
  const [qc] = useState(() => client ?? makeQueryClient())
  return (
    <QueryClientProvider client={qc}>
      <I18nProvider initial={lang}>
        <SessionProvider>{children}</SessionProvider>
      </I18nProvider>
    </QueryClientProvider>
  )
}
