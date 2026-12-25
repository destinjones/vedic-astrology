import { useId } from 'react';
import type { Eclipse } from '@vedic/sky';
import { grahaArt } from '../data/art';

/** What an eclipse looks like at its height: a black Sun with its corona, a ring of fire, a copper Moon. */
export function EclipseArt({ kind, type, size = 46 }: Pick<Eclipse, 'kind' | 'type'> & { size?: number }) {
  const id = useId();
  const url = (name: string) => `url(#${id}${name})`;
  const disc = (planet: 'sun' | 'moon', r: number) => <image href={grahaArt(planet).orb} x={100 - r} y={100 - r} width={2 * r} height={2 * r} />;
  const solar = kind === 'solar';
  const glow = solar ? (type === 'total' ? '#dfe6ff' : '#ffb14a') : type === 'total' ? '#e0532c' : '#b9c4ee';
  return (
    <svg className="eclipse-art" viewBox="0 0 200 200" width={size} height={size} aria-hidden>
      <defs>
        <radialGradient id={`${id}glow`}>
          <stop offset="0.5" stopColor={glow} stopOpacity={0.95} /><stop offset="0.68" stopColor={glow} stopOpacity={0.32} /><stop offset="1" stopColor={glow} stopOpacity={0} />
        </radialGradient>
        <filter id={`${id}soft`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" /></filter>
        <clipPath id={`${id}disc`}><circle cx="100" cy="100" r="58" /></clipPath>
        <radialGradient id={`${id}fire`}><stop offset="0.8" stopColor="#fffbe4" /><stop offset="0.92" stopColor="#ffcf62" /><stop offset="1" stopColor="#f38a22" /></radialGradient>
        <linearGradient id={`${id}dusk`} x1="0" y1="0" x2="1" y2="0.7"><stop offset="0.1" stopColor="#150b22" stopOpacity={0.9} /><stop offset="0.75" stopColor="#150b22" stopOpacity={0} /></linearGradient>
      </defs>
      <circle cx="100" cy="100" r="100" fill={url('glow')} />
      {solar && type === 'total' && (
        <>
          <g filter={url('soft')} fill="#eef2ff" opacity={0.75}>
            {[8, 64, 118, 171].map((turn, i) => <ellipse key={turn} cx="100" cy="100" rx={[97, 80, 92, 78][i]} ry={[11, 15, 9, 14][i]} transform={`rotate(${turn} 100 100)`} />)}
          </g>
          <circle cx="100" cy="100" r="58" fill="#05030f" stroke="#fff3d8" strokeWidth={2.4} />
          <g fill="#fff"><circle cx="143" cy="61" r="13" opacity={0.75} filter={url('soft')} /><circle cx="142" cy="61.5" r="6" /></g>
        </>
      )}
      {solar && type === 'annular' && <><circle cx="100" cy="100" r="60" fill={url('fire')} /><circle cx="100" cy="100" r="49" fill="#05030f" /></>}
      {solar && type !== 'total' && type !== 'annular' && <>{disc('sun', 58)}<circle cx="76" cy="84" r="57" fill="#05030f" /></>}
      {!solar && (
        <g clipPath={url('disc')} style={{ isolation: 'isolate' }}>
          {disc('moon', 58)}
          {type === 'total' && <circle cx="100" cy="100" r="58" fill="#d2562a" style={{ mixBlendMode: 'multiply' }} />}
          {type === 'total' && <circle cx="80" cy="80" r="70" fill={url('dusk')} opacity={0.6} />}
          {type === 'partial' && <circle cx="52" cy="72" r="66" fill="#220807" opacity={0.93} filter={url('soft')} />}
          {type === 'penumbral' && <rect x="40" y="40" width="120" height="120" fill={url('dusk')} />}
        </g>
      )}
    </svg>
  );
}
