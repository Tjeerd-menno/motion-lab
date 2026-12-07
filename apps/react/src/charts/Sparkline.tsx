import { useId } from "react";
import { scaleLinear } from "d3-scale";
import { area, line } from "d3-shape";
import { motion } from "motion/react";
import { Y_MAX } from "../data/model";
import type { ChannelId, Sample } from "../data/model";

export function Sparkline({ samples, channel, color, animated }: {
  samples: readonly Sample[];
  channel: ChannelId;
  color: string;
  animated: boolean;
}) {
  const id = useId();
  const width = 240, height = 66;
  const x = scaleLinear().domain([samples[0]?.timestamp ?? 0, samples.at(-1)?.timestamp ?? 1]).range([0, width]);
  const y = scaleLinear().domain([0, Y_MAX]).range([height - 2, 2]);
  const valid = (s: Sample) => s[channel] !== null;
  const path = line<Sample>().defined(valid).x(s => x(s.timestamp)).y(s => y(s[channel]!))(samples);
  const fill = area<Sample>().defined(valid).x(s => x(s.timestamp)).y0(height).y1(s => y(s[channel]!))(samples);
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.24" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && <path d={fill} fill={`url(#${id})`} />}
      {path && <motion.path d={path} fill="none" stroke={color} strokeWidth="1.7"
        vectorEffect="non-scaling-stroke" initial={animated ? { opacity: 0 } : false}
        animate={{ opacity: 1 }} transition={{ duration: animated ? 0.3 : 0 }} />}
    </svg>
  );
}
