import type { Subject } from '../lib/schemas'

/** Small hand-drawn style illustrations for each subject (decorative). */
export function SubjectArt({ subject, size = 64 }: { subject: Subject; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 64 64', 'aria-hidden': true as const }
  switch (subject) {
    case 'math':
      return (
        <svg {...common}>
          <rect x="6" y="10" width="52" height="40" rx="6" fill="#1d4a3c" />
          <rect x="6" y="10" width="52" height="40" rx="6" fill="none" stroke="#8a5100" strokeWidth="4" />
          <path d="M16 24h10M21 19v10M34 24h10M16 38h10M34 35h10M34 41h10" stroke="#fbfbf4" strokeWidth="3" strokeLinecap="round" />
          <circle cx="14" cy="56" r="4" fill="#f3b229" />
          <circle cx="26" cy="56" r="4" fill="#f3b229" />
          <circle cx="38" cy="56" r="4" fill="#f3b229" />
        </svg>
      )
    case 'evs':
      return (
        <svg {...common}>
          <circle cx="46" cy="16" r="8" fill="#f3b229" />
          <path d="M32 58V30" stroke="#8a5100" strokeWidth="4" strokeLinecap="round" />
          <path d="M32 36 Q16 34 14 20 Q30 20 32 36Z" fill="#3fa45f" />
          <path d="M32 44 Q48 42 50 28 Q34 28 32 44Z" fill="#2c7a3f" />
          <path d="M8 58h48" stroke="#8a5100" strokeWidth="4" strokeLinecap="round" />
        </svg>
      )
    case 'english':
      return (
        <svg {...common}>
          <path d="M8 14 Q20 10 32 16 V54 Q20 48 8 52Z" fill="#fbfbf4" stroke="#1b2433" strokeWidth="2.5" />
          <path d="M56 14 Q44 10 32 16 V54 Q44 48 56 52Z" fill="#dbe9fb" stroke="#1b2433" strokeWidth="2.5" />
          <text x="13" y="40" fontSize="16" fontWeight="700" fill="#0e6b74" fontFamily="Baloo 2, sans-serif">A</text>
          <text x="39" y="40" fontSize="16" fontWeight="700" fill="#b3263e" fontFamily="Baloo 2, sans-serif">b</text>
        </svg>
      )
    case 'hindi':
      return (
        <svg {...common}>
          <path d="M8 12h34a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H22l-10 8v-8H8a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6Z" fill="#fbfbf4" stroke="#1b2433" strokeWidth="2.5" />
          <text x="17" y="34" fontSize="20" fontWeight="700" fill="#b3263e" fontFamily="Baloo 2, Noto Sans Devanagari, sans-serif">अ</text>
          <circle cx="52" cy="50" r="9" fill="#f3b229" />
        </svg>
      )
    case 'kannada':
      return (
        <svg {...common}>
          <path d="M8 12h34a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H22l-10 8v-8H8a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6Z" fill="#fbfbf4" stroke="#1b2433" strokeWidth="2.5" />
          <text x="17" y="34" fontSize="20" fontWeight="700" fill="#0e6b74" fontFamily="Noto Sans Kannada, sans-serif">ಅ</text>
          <circle cx="52" cy="50" r="9" fill="#f3b229" />
        </svg>
      )
    case 'social':
      return (
        <svg {...common}>
          <circle cx="32" cy="32" r="22" fill="#d7eef0" stroke="#1b2433" strokeWidth="2.5" />
          <path d="M10 32h44M32 10c-8 7-8 37 0 44M32 10c8 7 8 37 0 44" fill="none" stroke="#0e6b74" strokeWidth="2.2" />
          <circle cx="48" cy="18" r="7" fill="#f3b229" />
        </svg>
      )
  }
}
