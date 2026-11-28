import React from 'react';

export type VisualId =
  | 'desk'
  | 'eraser'
  | 'marker'
  | 'mat'
  | 'tape'
  | 'first_aid_kit'
  | 'mummy'
  | 'prep_in'
  | 'prep_on'
  | 'prep_under'
  | 'lost_found'
  | 'sit'
  | 'vet'
  | 'bun'
  | `num_${number}`;

interface VocabVisualProps {
  emoji: string;
  visualId?: VisualId | string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'w-9 h-9', text: 'text-3xl', num: 'text-base' },
  md: { box: 'w-12 h-12 sm:w-14 sm:h-14', text: 'text-4xl sm:text-5xl', num: 'text-xl sm:text-2xl' },
  lg: { box: 'w-16 h-16 sm:w-20 sm:h-20', text: 'text-5xl sm:text-6xl', num: 'text-2xl sm:text-3xl' },
  xl: { box: 'w-22 h-22 sm:w-26 sm:h-26', text: 'text-7xl sm:text-8xl', num: 'text-4xl sm:text-5xl' },
};

export const VocabVisual: React.FC<VocabVisualProps> = ({
  emoji,
  visualId,
  size = 'md',
  className = '',
}) => {
  const s = SIZE_MAP[size];

  // Exact Number Badge (11–50, etc.) — eliminates misleading clock emojis like 3:00 for "15"!
  if (visualId && visualId.startsWith('num_')) {
    const numStr = visualId.replace('num_', '');
    return (
      <span
        className={`inline-flex items-center justify-center ${s.box} rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white font-black ${s.num} shadow-sm border-2 border-white/60 shrink-0 select-none ${className}`}
        aria-label={`number ${numStr}`}
      >
        {numStr}
      </span>
    );
  }

  switch (visualId) {
    // 1. School Desk (書桌) — unmistakable wooden desk, NEVER a chair!
    case 'desk':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="desk">
          <rect x="6" y="18" width="52" height="8" rx="3" fill="#B45309" />
          <rect x="8" y="16" width="48" height="6" rx="2.5" fill="#F59E0B" />
          <rect x="12" y="26" width="40" height="10" rx="2" fill="#D97706" />
          <rect x="27" y="29.5" width="10" height="3" rx="1.5" fill="#FEF3C7" />
          <rect x="12" y="36" width="5" height="20" rx="2" fill="#92400E" />
          <rect x="47" y="36" width="5" height="20" rx="2" fill="#92400E" />
          <rect x="17" y="46" width="30" height="3" rx="1.5" fill="#B45309" />
        </svg>
      );

    // 2. Eraser (橡皮擦) — classic pink & blue rubber eraser, NEVER soap!
    case 'eraser':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="eraser">
          <g transform="rotate(-18 32 34)">
            <rect x="8" y="20" width="32" height="24" rx="5" fill="#FB7185" stroke="#BE123C" strokeWidth="2.5" />
            <rect x="34" y="20" width="22" height="24" rx="4" fill="#38BDF8" stroke="#0369A1" strokeWidth="2.5" />
            <rect x="28" y="20" width="10" height="24" fill="#F8FAFC" stroke="#64748B" strokeWidth="2" />
            <line x1="13" y1="26" x2="24" y2="26" stroke="#FFE4E6" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        </svg>
      );

    // 3. Marker (簽字筆／彩色筆)
    case 'marker':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="marker">
          <g transform="rotate(-35 32 32)">
            <rect x="14" y="24" width="34" height="16" rx="4" fill="#F8FAFC" stroke="#334155" strokeWidth="2.5" />
            <rect x="22" y="24" width="18" height="16" fill="#8B5CF6" />
            <polygon points="14,26 6,30 6,34 14,38" fill="#8B5CF6" stroke="#334155" strokeWidth="2" />
            <rect x="46" y="25" width="8" height="14" rx="3" fill="#6D28D9" stroke="#334155" strokeWidth="2" />
          </g>
        </svg>
      );

    // 4. Floor Mat (墊子／腳踏墊) — NEVER a yarn ball!
    case 'mat':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="mat">
          <polygon points="12,22 52,22 58,46 6,46" fill="#D97706" stroke="#92400E" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="16,26 48,26 52,42 12,42" fill="#FCD34D" stroke="#B45309" strokeWidth="2" strokeLinejoin="round" />
          <line x1="20" y1="34" x2="44" y2="34" stroke="#92400E" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    // 5. Adhesive Tape (膠帶) — NEVER a band-aid!
    case 'tape':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="tape">
          <circle cx="28" cy="34" r="18" fill="#FDE68A" stroke="#D97706" strokeWidth="3" />
          <circle cx="28" cy="34" r="9" fill="#FFFFFF" stroke="#B45309" strokeWidth="2.5" />
          <path d="M36 48 L56 48 L56 38 L44 38" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
      );

    // 6. First Aid Kit (急救包)
    case 'first_aid_kit':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="first aid kit">
          <path d="M23 18 V14 C23 11.5 25 10 27.5 10 H36.5 C39 10 41 11.5 41 14 V18" fill="none" stroke="#DC2626" strokeWidth="4" />
          <rect x="8" y="18" width="48" height="36" rx="7" fill="#FFFFFF" stroke="#DC2626" strokeWidth="3" />
          <rect x="28" y="25" width="8" height="22" rx="2" fill="#EF4444" />
          <rect x="21" y="32" width="22" height="8" rx="2" fill="#EF4444" />
        </svg>
      );

    // 7. Mummy (木乃伊) — cute bandage-wrapped Halloween mummy
    case 'mummy':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="mummy">
          <circle cx="32" cy="32" r="24" fill="#F1F5F9" stroke="#64748B" strokeWidth="2.5" />
          <path d="M12 22 L52 18 M10 44 L54 40 M15 50 L49 48" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
          <rect x="13" y="25" width="38" height="12" rx="6" fill="#1E293B" />
          <circle cx="25" cy="31" r="3.5" fill="#FACC15" />
          <circle cx="39" cy="31" r="3.5" fill="#FACC15" />
        </svg>
      );

    // 8. Preposition: IN (在……裡面 — red ball INSIDE an open box)
    case 'prep_in':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="in the box">
          <polygon points="10,26 54,26 48,18 16,18" fill="#F59E0B" stroke="#92400E" strokeWidth="2" />
          <circle cx="32" cy="27" r="10" fill="#EF4444" stroke="#991B1B" strokeWidth="2.5" />
          <rect x="10" y="28" width="44" height="26" rx="4" fill="#FBBF24" stroke="#92400E" strokeWidth="2.5" />
          <text x="32" y="46" textAnchor="middle" fontSize="13" fontWeight="900" fill="#78350F">IN</text>
        </svg>
      );

    // 9. Preposition: ON (在……上面 — red ball ON TOP OF a box)
    case 'prep_on':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="on the box">
          <circle cx="32" cy="17" r="10" fill="#EF4444" stroke="#991B1B" strokeWidth="2.5" />
          <rect x="10" y="28" width="44" height="26" rx="4" fill="#FBBF24" stroke="#92400E" strokeWidth="2.5" />
          <text x="32" y="46" textAnchor="middle" fontSize="13" fontWeight="900" fill="#78350F">ON</text>
        </svg>
      );

    // 10. Preposition: UNDER (在……底下 — red ball UNDER a table/box)
    case 'prep_under':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="under the table">
          <rect x="8" y="14" width="48" height="10" rx="3" fill="#D97706" stroke="#92400E" strokeWidth="2.5" />
          <rect x="12" y="24" width="5" height="28" rx="2" fill="#92400E" />
          <rect x="47" y="24" width="5" height="28" rx="2" fill="#92400E" />
          <circle cx="32" cy="42" r="10" fill="#EF4444" stroke="#991B1B" strokeWidth="2.5" />
        </svg>
      );

    // 11. Lost and Found Box (失物招領處)
    case 'lost_found':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="Lost and Found">
          <rect x="10" y="22" width="44" height="32" rx="5" fill="#FDE68A" stroke="#B45309" strokeWidth="2.5" />
          <path d="M10 22 L18 12 H46 L54 22" fill="#F59E0B" stroke="#B45309" strokeWidth="2.5" strokeLinejoin="round" />
          <text x="32" y="45" textAnchor="middle" fontSize="22" fontWeight="900" fill="#B45309">?</text>
        </svg>
      );

    // 12. Sit (坐 — person sitting on chair, distinct from empty chair)
    case 'sit':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="sit">
          <circle cx="28" cy="15" r="7" fill="#FDBA74" stroke="#9A3412" strokeWidth="2" />
          <path d="M26 24 L26 38 L42 38 L44 52" fill="none" stroke="#2563EB" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M16 26 V42 H36 M18 42 V54 M34 42 V54" fill="none" stroke="#92400E" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );

    // 13. Vet (獸醫 — paw + medical cross)
    case 'vet':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="vet">
          <circle cx="32" cy="32" r="26" fill="#ECFDF5" stroke="#10B981" strokeWidth="3" />
          <rect x="28" y="14" width="8" height="20" rx="2" fill="#EF4444" />
          <rect x="22" y="20" width="20" height="8" rx="2" fill="#EF4444" />
          <circle cx="23" cy="44" r="3.5" fill="#92400E" />
          <circle cx="32" cy="41" r="3.5" fill="#92400E" />
          <circle cx="41" cy="44" r="3.5" fill="#92400E" />
          <ellipse cx="32" cy="49" rx="7" ry="4.5" fill="#92400E" />
        </svg>
      );

    // 14. Bun (小圓麵包 — golden round bun, NOT a hamburger!)
    case 'bun':
      return (
        <svg viewBox="0 0 64 64" className={`${s.box} shrink-0 ${className}`} aria-label="bun">
          <path d="M10 42 C10 22 54 22 54 42 C54 48 48 50 32 50 C16 50 10 48 10 42 Z" fill="#F59E0B" stroke="#92400E" strokeWidth="2.5" />
          <ellipse cx="26" cy="31" rx="2.5" ry="1.5" fill="#FEF3C7" />
          <ellipse cx="36" cy="29" rx="2.5" ry="1.5" fill="#FEF3C7" />
          <ellipse cx="42" cy="35" rx="2.5" ry="1.5" fill="#FEF3C7" />
        </svg>
      );

    default:
      return (
        <span className={`${s.text} leading-none shrink-0 select-none ${className}`}>
          {emoji}
        </span>
      );
  }
};
