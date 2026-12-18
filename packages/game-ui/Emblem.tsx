export type Result = 'victory' | 'paused' | 'defeat';

export function Emblem({ state }: { state: Result }) {
  const won = state === 'victory';
  const colors = won ? ['#fffbc0','#ffc937','#ff8421'] :
    state === 'paused' ? ['#baffff','#47cfff','#3267eb'] : ['#ffdbb7','#ff7262','#ca3158'];
  return (
    <svg className="emblem" viewBox="0 0 200 108" aria-hidden="true">
      <defs>
        <linearGradient id="medal" x2="0" y2="1">
          {colors.map((c, i) => <stop key={c} offset={i / 2} stopColor={c} />)}
        </linearGradient>
        <path id="gleam" d="M0 -10 Q1 -1 8 0 Q1 1 0 10 Q-1 1 -8 0 Q-1 -1 0 -10" />
      </defs>
      {[false, true].map(right => (
        <g key={String(right)} transform={right ? 'translate(200) scale(-1 1)' : undefined}>
          <g fill="url(#medal)">
            <path d="M72 92Q49 80 45 54Q45 81 72 92 M66 89Q55 76 36 78Q49 93 66 89 M55 79Q55 65 34 57Q39 75 55 79 M48 64Q54 50 39 37Q34 51 48 64" />
            <use href="#gleam" x="53" y="21" />
          </g>
          <use href="#gleam" x="21" y="46" fill="white" />
          {won && <g className="confetti">
            <path fill="#67efff" d="M5 21l6 -4 6 9 -6 4z"/>
            <path fill="#ff799c" d="M71 1l5 2 -3 8 -5 -2z"/>
            <path fill="#ffca40" d="M20 81l7 -9 5 5 -7 9z"/>
          </g>}
        </g>
      ))}
      {won ? <g strokeLinejoin="round">
        <path d="M75 29H58Q58 60 86 60M125 29H142Q142 60 114 60" stroke="#ffb321" strokeWidth="7" fill="none"/>
        <path d="M94 64H106V76L119 84H81L94 76Z" fill="url(#medal)" />
        <rect x="76" y="83" width="48" height="12" rx="4" fill="#c2640a" />
        <rect x="76" y="81" width="48" height="10" rx="4" fill="url(#medal)" />
        <path d="M69 21H131Q129 69 100 70Q71 69 69 21Z" fill="url(#medal)" stroke="#ffcf47" strokeWidth="2"/>
        <path d="M76 25Q78 50 86 54L84 25" fill="#fff9c0"/>
        <rect x="65" y="15" width="70" height="10" rx="5" fill="url(#medal)" />
        <path d="M100 30L105 40L116 41L108 49L110 60L100 54L90 60L92 49L84 41L95 40Z" fill="#fff9c7" stroke="#e68b0c" strokeWidth="2"/>
      </g> : <g>
        <circle cx="100" cy="53" r="39" fill="url(#medal)" stroke={colors[0]} strokeWidth="3"/>
        <circle cx="100" cy="53" r="32" fill="none" stroke={colors[2]} strokeWidth="3"/>
        <path fill="white" d={state === 'paused' ? 'M86 36h10v34H86zM104 36h10v34h-10z' : 'M80 34h40L100 74Z'} />
        {state === 'defeat' && <path d="M100 42v12m0 5v1" stroke="#cc354b" strokeWidth="5" strokeLinecap="round" />}
      </g>}
    </svg>
  );
}
