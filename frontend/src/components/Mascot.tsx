/** Saathi — a round little parakeet friend. Purely decorative unless given a label. */
export function Mascot({
  size = 96,
  mood = 'happy',
  label,
  className = '',
}: {
  size?: number
  mood?: 'happy' | 'thinking' | 'listening' | 'cheer'
  label?: string
  className?: string
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {/* tail */}
      <path d="M38 92 L22 112 L44 102 Z" fill="#2c7a3f" />
      {/* body */}
      <ellipse cx="60" cy="66" rx="38" ry="40" fill="#3fa45f" />
      <ellipse cx="62" cy="80" rx="22" ry="20" fill="#c7ecd0" />
      {/* wing */}
      <path d="M26 66 Q30 92 54 96 Q40 80 42 62 Z" fill="#2c7a3f" />
      {/* head tuft */}
      <path d="M56 26 Q60 12 70 20 Q64 22 64 30 Z" fill="#2c7a3f" />
      {/* eyes */}
      <circle cx="48" cy="52" r="10" fill="#fff" />
      <circle cx="76" cy="52" r="10" fill="#fff" />
      {mood === 'thinking' ? (
        <>
          <circle cx="51" cy="48" r="4.5" fill="#1b2433" />
          <circle cx="79" cy="48" r="4.5" fill="#1b2433" />
        </>
      ) : mood === 'cheer' ? (
        <>
          <path d="M42 54 Q48 46 54 54" stroke="#1b2433" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M70 54 Q76 46 82 54" stroke="#1b2433" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="49" cy="53" r="4.5" fill="#1b2433" />
          <circle cx="77" cy="53" r="4.5" fill="#1b2433" />
        </>
      )}
      {/* beak */}
      <path d="M56 60 Q62 56 68 60 Q66 70 62 72 Q58 70 56 60 Z" fill="#f3b229" stroke="#8a5100" strokeWidth="1.5" />
      {/* cheeks */}
      <circle cx="38" cy="64" r="5" fill="#f6a5b8" opacity="0.8" />
      <circle cx="86" cy="64" r="5" fill="#f6a5b8" opacity="0.8" />
      {/* feet */}
      <path d="M50 104 v8 M46 112 h8 M70 104 v8 M66 112 h8" stroke="#8a5100" strokeWidth="3" strokeLinecap="round" />
      {mood === 'listening' && (
        <g stroke="#f3b229" strokeWidth="4" fill="none" strokeLinecap="round">
          <path d="M100 44 Q108 56 100 68" />
          <path d="M108 36 Q120 56 108 76" />
        </g>
      )}
      {mood === 'thinking' && (
        <g fill="#f3b229">
          <circle cx="98" cy="28" r="4" />
          <circle cx="106" cy="18" r="5" />
          <circle cx="114" cy="6" r="5" />
        </g>
      )}
    </svg>
  )
}
