import { scoreColor, signed } from './scale';
import './dial.css';

/** A half-circle dial from demanding to supportive, marked at the score. */
export function Dial({ score, label }: { score: number; label: string }) {
  const at = (v: number, r: number) => {
    const a = Math.PI * (1 - (v + 100) / 200);
    return `${(100 + r * Math.cos(a)).toFixed(2)},${(98 - r * Math.sin(a)).toFixed(2)}`;
  };
  const steps = Array.from({ length: 40 }, (_, i) => i * 5 - 100);
  // the arc swells from neutral to the score
  const lit = (v: number) => (score >= 0 ? v >= 0 && v < score : v < 0 && v + 5 > score);
  return (
    <svg className="vt-dial" viewBox="0 0 200 118" role="img" aria-label={`${signed(score)} on a scale from -100 to +100: ${label}`}>
      {steps.map((v) => <path key={v} d={`M${at(v + 0.8, 84)} A84,84 0 0 1 ${at(v + 4.2, 84)}`} fill="none" stroke={lit(v) ? (score >= 0 ? 'var(--good)' : 'var(--bad)') : scoreColor(v + 2.5, 0.7)} strokeWidth={lit(v) ? 17 : 9} />)}
      <path d={`M${at(score, 68)} L${at(score, 97)}`} className="vt-needle is-halo" />
      <path d={`M${at(score, 68)} L${at(score, 97)}`} className="vt-needle" />
      <text x={100} y={84} textAnchor="middle" className="vt-dial-score">{signed(score)}</text>
      <text x={100} y={106} textAnchor="middle" className="vt-dial-label">{label}</text>
    </svg>
  );
}
