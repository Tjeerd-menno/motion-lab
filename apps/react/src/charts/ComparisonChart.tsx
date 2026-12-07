import { scaleBand, scaleLinear } from "d3-scale";
import { motion } from "motion/react";
import { CHANNELS, LIMIT, Y_MAX, formatValue, summarize } from "../data/model";
import type { Sample } from "../data/model";

export function ComparisonChart({ samples, animated }: { samples: readonly Sample[]; animated: boolean }) {
  const width = 460, height = 220, left = 44, right = 448, top = 14, bottom = 178;
  const groups = ["Mean", "Maximum"] as const;
  const x = scaleBand<string>().domain(groups).range([left, right]).padding(0.38);
  const sub = scaleBand<string>().domain(CHANNELS.map(c => c.id)).range([0, x.bandwidth()]).padding(0.16);
  const y = scaleLinear().domain([0, Y_MAX]).range([bottom, top]);
  const stats = CHANNELS.map(channel => ({ ...channel, ...summarize(samples, channel.id) }));
  return <>
    <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Mean and maximum activity for both detectors">
      {y.ticks(4).map(t => <g key={t}>
        <line x1={left} x2={right} y1={y(t)} y2={y(t)} className="gridline" />
        <text x={left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" className="axis-label">{t}</text>
      </g>)}
      {groups.map(group => <g key={group}>
        <text x={x(group)! + x.bandwidth() / 2} y={bottom + 25} textAnchor="middle" className="axis-label">{group}</text>
        {stats.map(s => {
          const value = group === "Mean" ? s.mean : s.max;
          const xpos = x(group)! + sub(s.id)!;
          if (value === null) return <text key={s.id} x={xpos + sub.bandwidth() / 2} y={bottom - 6} textAnchor="middle" className="axis-label">N/A</text>;
          const animateBar = animated && value < LIMIT;
          return <g key={s.id}>
            <motion.rect x={xpos} width={sub.bandwidth()} rx={4} fill={s.color}
              initial={false} animate={{ attrY: y(value), height: bottom - y(value) }} transition={{ duration: animateBar ? 0.32 : 0, ease: "easeOut" }}>
              <title>{s.label} · {group}: {formatValue(value)} MBq</title>
            </motion.rect>
            <text x={xpos + sub.bandwidth() / 2} y={y(value) - 7} textAnchor="middle" className="bar-value">{formatValue(value)}</text>
          </g>;
        })}
      </g>)}
      <line x1={left} x2={right} y1={y(LIMIT)} y2={y(LIMIT)} stroke="var(--danger)" strokeDasharray="5 5" />
    </svg>
    <table className="stats-table"><thead><tr><th>Detector</th><th>Mean</th><th>Max</th><th>Missing</th></tr></thead>
      <tbody>{stats.map(s => <tr key={s.id}><th scope="row"><span className="dot" style={{ background: s.color }} />{s.label}</th>
        <td>{formatValue(s.mean)}</td><td>{formatValue(s.max)}</td><td>{s.missing}</td></tr>)}</tbody>
    </table>
  </>;
}
