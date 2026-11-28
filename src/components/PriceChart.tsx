import { eur } from "@/lib/calc";

const COLORS = ["#0f4d34", "#f26a1b", "#2f6f8f", "#8b1e3f", "#6b8e23", "#7a5c3e", "#5b4b8a"];

/** Graf najnižje akcijske cene na enoto po tednih, ena črta na trgovca. */
export function PriceChart({ data, unit }: { data: { week: string; prices: Record<string, number> }[]; unit: string }) {
  if (data.length < 2) return <p className="text-sm text-muted">Za graf potrebujemo podatke vsaj dveh tednov.</p>;
  const retailers = [...new Set(data.flatMap((d) => Object.keys(d.prices)))];
  const vals = data.flatMap((d) => Object.values(d.prices));
  const min = Math.min(...vals) * 0.9, max = Math.max(...vals) * 1.05;
  const W = 640, H = 240, L = 48, R = 12, T = 12, B = 28;
  const x = (i: number) => L + (i * (W - L - R)) / (data.length - 1);
  const y = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const ticks = [min, (min + max) / 2, max];
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Gibanje cene po tednih">
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#d9e0dc" /><text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#5a6a62">{t.toFixed(2).replace(".", ",")}</text></g>)}
        {data.map((d, i) => <text key={d.week} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#5a6a62">{d.week.slice(8, 10)}. {Number(d.week.slice(5, 7))}.</text>)}
        {retailers.map((r, ri) => {
          const pts = data.map((d, i) => (d.prices[r] != null ? [x(i), y(d.prices[r])] : null));
          const segs: string[] = []; let cur = "";
          pts.forEach((p) => { if (p) cur += `${cur ? "L" : "M"}${p[0]},${p[1]}`; else if (cur) { segs.push(cur); cur = ""; } });
          if (cur) segs.push(cur);
          return <g key={r}>{segs.map((s, k) => <path key={k} d={s} fill="none" stroke={COLORS[ri % COLORS.length]} strokeWidth="2.5" />)}
            {pts.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r="3.5" fill={COLORS[ri % COLORS.length]}><title>{`${r}: ${eur(data[i].prices[r])}/${unit}`}</title></circle>)}</g>;
        })}
      </svg>
      <figcaption className="flex flex-wrap gap-3 text-sm mt-1">
        {retailers.map((r, i) => <span key={r} className="flex items-center gap-1"><span className="w-3 h-3 rounded-full inline-block" style={{ background: COLORS[i % COLORS.length] }} />{r}</span>)}
        <span className="text-muted">€/{unit}, najnižja akcijska cena v tednu</span>
      </figcaption>
    </figure>
  );
}
