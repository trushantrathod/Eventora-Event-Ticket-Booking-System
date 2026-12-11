import { useState } from 'react';
import { Music, Mic, Trophy, Theater, Users, Palette, Ticket } from 'lucide-react';

// Category illustrations are not official event photographs. The local fallback
// also works offline; stock photographs may be replaced by your own licensed files.
const themes = {
  concert: { label: 'Music', Icon: Music, color: '#342354', photo: 'photo-1579829984491-b0460ee17cae' },
  comedy: { label: 'Comedy', Icon: Mic, color: '#713e38', photo: 'photo-1516280440614-37939bbacd81' },
  sports: { label: 'Sports', Icon: Trophy, color: '#183e34', photo: 'photo-1522778119026-d647f0596c20' },
  theatre: { label: 'Theatre', Icon: Theater, color: '#572b42', photo: 'photo-1503095396549-807759245b35' },
  conference: { label: 'Conference', Icon: Users, color: '#233e61', photo: 'photo-1540575467063-178a50c2df87' },
  workshop: { label: 'Workshop', Icon: Palette, color: '#75492f', photo: 'photo-1513364776144-60967b0f800f' },
};
export function EventPoster({ category, name, wide = false }: { category: string; name?: string; wide?: boolean }) {
  const key = category.toLowerCase() as keyof typeof themes;
  const style = (Object.hasOwn(themes, key) ? themes[key] : undefined) ?? { label: category || 'Event', Icon: Ticket, color: '#34324c', photo: themes.concert.photo };
  const [failedPhoto, setFailedPhoto] = useState('');
  const url = `https://images.unsplash.com/${style.photo}?auto=format&fit=crop&w=${wide ? 1400 : 640}&q=80`;
  const Icon = style.Icon;
  return <div className={`market-poster ${wide ? 'market-poster-wide' : ''}`} style={{ backgroundColor: style.color }}>
    <div className="market-poster-fallback" aria-hidden="true"><Icon strokeWidth={1} /></div>
    {failedPhoto !== url && <img src={url} alt="" loading={wide ? 'eager' : 'lazy'} onError={() => setFailedPhoto(url)} />}
    <div className="market-poster-shade" />
    <div className="market-poster-copy"><span>{style.label}</span>{name && <strong>{name}</strong>}<small>Illustrative artwork</small></div>
  </div>;
}
