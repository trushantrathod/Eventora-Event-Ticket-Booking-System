const themes = {
  concert: { label: 'LIVE MUSIC', line: 'TURN IT UP', tone: 'music' },
  conference: { label: 'IDEAS & PEOPLE', line: 'WHAT’S NEXT?', tone: 'ideas' },
  sports: { label: 'LIVE SPORTS', line: 'GAME ON', tone: 'sport' },
  theatre: { label: 'ON STAGE', line: 'THE SHOW', tone: 'stage' },
  comedy: { label: 'STAND-UP', line: 'LAUGH OUT', tone: 'laugh' },
  workshop: { label: 'GET CREATIVE', line: 'MAKE STUFF', tone: 'make' },
} as const;

export function EventArtwork({ category }: { category: string }) {
  const theme = themes[category.toLowerCase() as keyof typeof themes] ?? { label: 'GO OUT', line: 'BE THERE', tone: 'ideas' };
  return (
    <div className={`event-art art-${theme.tone}`} aria-hidden="true">
      <div className="art-grain" />
      <svg className="art-shapes" viewBox="0 0 300 240" fill="none" preserveAspectRatio="xMidYMid slice">
        {theme.tone === 'music' && <><circle cx="205" cy="117" r="102" fill="#16141a"/><circle cx="205" cy="117" r="80" stroke="#f6cf61" strokeWidth="1.5"/><circle cx="205" cy="117" r="65" stroke="#f6cf61"/><circle cx="205" cy="117" r="49" stroke="#f6cf61"/><circle cx="205" cy="117" r="32" fill="#ee7455"/><circle cx="205" cy="117" r="6" fill="#18151b"/></>}
        {theme.tone === 'sport' && <><circle cx="218" cy="128" r="94" fill="#e6f5c0" stroke="#163e36" strokeWidth="5"/><path d="M125 128H312M218 34V222M151 60Q270 128 151 196M285 60Q166 128 285 196" stroke="#163e36" strokeWidth="4"/><path d="M0 230L300 0" stroke="#d3ed7f" strokeWidth="2" strokeDasharray="7 8"/></>}
        {theme.tone === 'stage' && <><path d="M120 235L160 22H278L300 235Z" fill="#f1b96c"/><path d="M0 0H150Q118 108 45 240H0ZM300 0H250Q270 110 300 240Z" fill="#792938"/><path d="M20 0Q45 140 8 240M65 0Q90 110 30 240M110 0Q130 100 60 240" stroke="#ed9b8e" strokeWidth="2" opacity=".65"/><ellipse cx="220" cy="211" rx="62" ry="16" fill="#982f40"/></>}
        {theme.tone === 'laugh' && <><circle cx="208" cy="125" r="91" fill="#f8df76" stroke="#342144" strokeWidth="4"/><path d="M165 114Q180 96 195 114M222 114Q237 96 252 114M169 147Q208 200 247 147Z" stroke="#342144" strokeWidth="5" strokeLinecap="round"/><path d="M115 38l-18-20m176 13l18-22m-8 170l17 10" stroke="#342144" strokeWidth="5"/></>}
        {theme.tone === 'make' && <><rect x="137" y="30" width="125" height="170" rx="12" fill="#f6e4b8" transform="rotate(13 200 115)"/><circle cx="220" cy="86" r="38" fill="#d66344"/><path d="M153 171L240 107L263 192Z" fill="#315f59"/><path d="M108 205L258 20" stroke="#302b24" strokeWidth="8" strokeLinecap="round"/></>}
        {theme.tone === 'ideas' && <><path d="M120 22H275V182H120Z" fill="#e7dafa"/><circle cx="197" cy="102" r="64" fill="#513c83"/><path d="M197 35V169M130 102H264M150 55L244 149M150 149L244 55" stroke="#e7dafa" strokeWidth="7"/><circle cx="197" cy="102" r="17" fill="#ef9d72"/></>}
      </svg>
      <span className="art-kicker">{theme.label}</span>
      <div className="art-caption"><span className="art-title">{theme.line}</span><span className="art-edition">EVENTORA / OUT & ABOUT</span></div>
    </div>
  );
}
