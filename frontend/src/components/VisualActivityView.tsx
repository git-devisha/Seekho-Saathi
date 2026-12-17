import type { VisualActivity } from '../lib/schemas'

/** Counting / number line / grouping pictures sent by the tutor. Capped so it never floods a small screen. */
export function VisualActivityView({ a }: { a: VisualActivity }) {
  const n = Math.max(0, Math.min(a.items, 30))
  return (
    <figure className="rounded-2xl bg-white p-4">
      {a.kind === 'counting' && (
        <div className="flex flex-wrap gap-2 text-3xl" aria-hidden>
          {Array.from({ length: n }, (_, i) => (
            <span key={i}>{a.emoji}</span>
          ))}
        </div>
      )}
      {a.kind === 'grouping' && (
        <div className="flex flex-wrap gap-3" aria-hidden>
          {Array.from({ length: Math.ceil(n / 5) }, (_, g) => (
            <div key={g} className="flex flex-wrap gap-1 rounded-xl border-2 border-dashed border-peacock p-2 text-2xl">
              {Array.from({ length: Math.min(5, n - g * 5) }, (_, i) => (
                <span key={i}>{a.emoji}</span>
              ))}
            </div>
          ))}
        </div>
      )}
      {a.kind === 'number_line' && (
        <div className="overflow-x-auto pb-2" aria-hidden>
          <svg width={Math.max(280, (n + 1) * 32)} height="64" className="block">
            <line x1="12" y1="30" x2={(n + 1) * 32 - 8} y2="30" stroke="#1b2433" strokeWidth="3" />
            {Array.from({ length: n + 1 }, (_, i) => (
              <g key={i} transform={`translate(${16 + i * 32},0)`}>
                <line y1="22" y2="38" stroke="#1b2433" strokeWidth="2" />
                <text y="58" textAnchor="middle" fontSize="15" fill="#1b2433">
                  {i}
                </text>
              </g>
            ))}
            <text x={16 + n * 32} y="16" textAnchor="middle" fontSize="18">
              {a.emoji}
            </text>
          </svg>
        </div>
      )}
      <figcaption className="mt-2 text-lg">{a.caption}</figcaption>
    </figure>
  )
}
