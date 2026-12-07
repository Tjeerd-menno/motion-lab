import { useId, useMemo, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { scaleLinear, scaleUtc } from "d3-scale";
import { area, line } from "d3-shape";
import { motion } from "motion/react";
import { CHANNELS, LIMIT, Y_MAX, formatTime, formatValue, nearestSample, samplesForPlot, samplesInRange } from "../data/model";
import type { ChannelId, RangeSeconds, Sample } from "../data/model";
import { useAnimatedWindow } from "./useAnimatedWindow";

const W = 940, H = 330;
const P = { left: 58, right: 24, top: 24, bottom: 42 };
const RIGHT = W - P.right, BOTTOM = H - P.bottom;
export type ChartMode = "line" | "area";

interface Props {
  samples: readonly Sample[];
  range: RangeSeconds;
  mode: ChartMode;
  channels: readonly ChannelId[];
  animated: boolean;
}

export function TimeSeriesChart({ samples, range, mode, channels, animated }: Props) {
  const id = useId();
  const [pointerX, setPointerX] = useState<number | null>(null);
  const [keyboardTime, setKeyboardTime] = useState<number | null>(null);
  const latest = samples.at(-1);
  const end = latest?.timestamp ?? 0;
  const critical = CHANNELS.some(({ id: channel }) => latest?.[channel] != null && latest[channel]! >= LIMIT);
  const missing = CHANNELS.some(({ id: channel }) => latest?.[channel] == null);
  // Critical/missing updates bypass the presentation animation.
  const displayedEnd = useAnimatedWindow(end, animated && !critical && !missing);
  const start = displayedEnd - range * 1000;
  const x = useMemo(() => scaleUtc().domain([new Date(start), new Date(displayedEnd)]).range([P.left, RIGHT]), [start, displayedEnd]);
  const y = useMemo(() => scaleLinear().domain([0, Y_MAX]).range([BOTTOM, P.top]), []);
  const visible = useMemo(() => samplesInRange(samples, start, displayedEnd), [samples, start, displayedEnd]);
  const plot = useMemo(() => samplesForPlot(samples, start, displayedEnd), [samples, start, displayedEnd]);
  const selected = pointerX !== null
    ? nearestSample(visible, +x.invert(pointerX))
    : keyboardTime !== null ? nearestSample(visible, keyboardTime) : undefined;
  const yTicks = y.ticks(6);
  const xTicks = Array.from({ length: 5 }, (_, i) => new Date(start + (displayedEnd - start) * i / 4));

  function onPointerMove(event: PointerEvent<SVGRectElement>) {
    const svg = event.currentTarget.ownerSVGElement;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return;
    const point = svg.createSVGPoint();
    point.x = event.clientX; point.y = event.clientY;
    const local = point.matrixTransform(matrix.inverse());
    setKeyboardTime(null);
    setPointerX(Math.max(P.left, Math.min(RIGHT, local.x)));
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(event.key)) return;
    event.preventDefault();
    setPointerX(null);
    if (event.key === "Escape") { setKeyboardTime(null); return; }
    if (!visible.length) return;
    const current = selected ? visible.indexOf(selected) : visible.length - 1;
    const index = event.key === "Home" ? 0 : event.key === "End" ? visible.length - 1
      : Math.max(0, Math.min(visible.length - 1, current + (event.key === "ArrowLeft" ? -1 : 1)));
    setKeyboardTime(visible[index].timestamp);
  }

  return (
    <div className="time-series">
      <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="group" tabIndex={0}
        aria-label="Activity trend in MBq. Use arrow keys, Home and End to inspect samples. Escape clears selection."
        onKeyDown={onKeyDown} onBlur={() => setKeyboardTime(null)}>
        <defs>
          <clipPath id={`${id}-clip`}><rect x={P.left} y={P.top} width={RIGHT - P.left} height={BOTTOM - P.top} /></clipPath>
          {CHANNELS.map(channel => <linearGradient key={channel.id} id={`${id}-${channel.id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={channel.color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={channel.color} stopOpacity="0.015" />
          </linearGradient>)}
        </defs>
        <text className="axis-label" x={P.left} y={12}>MBq</text>
        {yTicks.map(t => <g key={t}>
          <line className="gridline" x1={P.left} x2={RIGHT} y1={y(t)} y2={y(t)} />
          <text className="axis-label" x={P.left - 10} y={y(t)} textAnchor="end" dominantBaseline="middle">{t}</text>
        </g>)}
        {xTicks.map((tick, i) => <g key={i}>
          <line className="gridline vertical" x1={x(tick)} x2={x(tick)} y1={P.top} y2={BOTTOM} />
          <text className="axis-label" x={x(tick)} y={BOTTOM + 23} textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"}>{formatTime(+tick)}</text>
        </g>)}
        <g clipPath={`url(#${id}-clip)`}>
          <rect x={P.left} y={P.top} width={RIGHT - P.left} height={y(LIMIT) - P.top} fill="var(--danger)" opacity="0.055" />
          {CHANNELS.map(channel => {
            if (!channels.includes(channel.id)) return null;
            const valid = (sample: Sample) => sample[channel.id] !== null;
            const path = line<Sample>().defined(valid).x(s => x(s.timestamp)).y(s => y(s[channel.id]!))(plot);
            const fill = area<Sample>().defined(valid).x(s => x(s.timestamp)).y0(BOTTOM).y1(s => y(s[channel.id]!))(plot);
            return <g key={channel.id}>
              {fill && <motion.path d={fill} fill={`url(#${id}-${channel.id})`} initial={false}
                animate={{ opacity: mode === "area" ? 1 : 0 }} transition={{ duration: animated ? 0.25 : 0 }} />}
              {path && <path d={path} fill="none" stroke={channel.color} strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
              {visible.filter((s, i) => valid(s) && (s[channel.id]! >= LIMIT || i === visible.length - 1 ||
                ((i === 0 || !valid(visible[i - 1])) && (i === visible.length - 1 || !valid(visible[i + 1]))))).map(s =>
                <circle key={s.timestamp} cx={x(s.timestamp)} cy={y(s[channel.id]!)} r={s[channel.id]! >= LIMIT ? 4 : 3} fill={s[channel.id]! >= LIMIT ? "var(--danger)" : channel.color} />)}
            </g>;
          })}
          <line x1={P.left} x2={RIGHT} y1={y(LIMIT)} y2={y(LIMIT)} stroke="var(--danger)" strokeDasharray="5 5" strokeWidth="1.3" />
          {selected && <g>
            <line x1={x(selected.timestamp)} x2={x(selected.timestamp)} y1={P.top} y2={BOTTOM} stroke="var(--muted)" strokeDasharray="4 4" />
            {CHANNELS.filter(c => channels.includes(c.id) && selected[c.id] !== null).map(c =>
              <circle key={c.id} cx={x(selected.timestamp)} cy={y(selected[c.id]!)} r={5} fill={c.color} stroke="var(--panel)" strokeWidth="2" />)}
          </g>}
        </g>
        <text x={RIGHT - 5} y={y(LIMIT) - 7} textAnchor="end" className="limit-label">LIMIT · {LIMIT}</text>
        <rect x={P.left} y={P.top} width={RIGHT - P.left} height={BOTTOM - P.top} fill="transparent" className="pointer-overlay"
          onPointerMove={onPointerMove} onPointerDown={onPointerMove} onPointerLeave={() => setPointerX(null)} />
      </svg>
      <div className="inspection" aria-live={keyboardTime !== null ? "polite" : "off"}>
        <span className="inspection-time">{selected ? `${formatTime(selected.timestamp)} UTC` : "Inspect a point · hover or use arrow keys"}</span>
        {selected && CHANNELS.filter(c => channels.includes(c.id)).map(c => <span key={c.id} className="inspection-value">
          <span className="dot" style={{ background: c.color }} />{c.label}: <strong>{selected[c.id] === null ? "Missing" : `${formatValue(selected[c.id])} MBq`}</strong>
        </span>)}
      </div>
    </div>
  );
}
