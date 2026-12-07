import { useMemo, useState } from "react";
import { Gallery } from "./gallery/Gallery";
import { defaultTheme, themeModes, palettes, paletteLabels } from "./theme/settings";
import type { ThemeMode, Palette } from "./theme/settings";
import { motion, useReducedMotion } from "motion/react";
import { Sparkline } from "./charts/Sparkline";
import { ComparisonChart } from "./charts/ComparisonChart";
import { TimeSeriesChart } from "./charts/TimeSeriesChart";
import type { ChartMode } from "./charts/TimeSeriesChart";
import { CHANNELS, LIMIT, formatTime, formatValue, samplesInRange, summarize } from "./data/model";
import type { ChannelId, RangeSeconds } from "./data/model";
import { useSimulator } from "./data/useSimulator";

export default function App() {
  const { history, running, setRunning, add, reset } = useSimulator();
  const [theme, setTheme] = useState<ThemeMode>(defaultTheme.mode);
  const [palette, setPalette] = useState<Palette>(defaultTheme.palette);
  const [range, setRange] = useState<RangeSeconds>(60);
  const [mode, setMode] = useState<ChartMode>("area");
  const [motionEnabled, setMotionEnabled] = useState(true);
  const [channels, setChannels] = useState<ChannelId[]>(["a", "b"]);
  const reducedMotion = useReducedMotion();
  const animated = motionEnabled && !reducedMotion;
  const latest = history[history.length - 1];
  const visible = useMemo(() => samplesInRange(history, latest.timestamp - range * 1000, latest.timestamp), [history, latest.timestamp, range]);
  const critical = CHANNELS.some(c => latest[c.id] !== null && latest[c.id]! >= LIMIT);
  const missing = CHANNELS.some(c => latest[c.id] === null);
  const breaches = CHANNELS.reduce((n, c) => n + summarize(visible, c.id).breaches, 0);
  const toggleChannel = (channel: ChannelId) => setChannels(current => current.includes(channel)
    ? current.length === 1 ? current : current.filter(c => c !== channel) : [...current, channel]);

  return <main className="dashboard" data-theme={theme} data-palette={palette}>
    <header className="page-header">
      <div><div className="eyebrow"><span className="brand-mark">◈</span> MOTION LAB <span className="slash">/</span> ENGINEERING DEMO</div>
        <h1>Activity monitoring<span className="title-dot">.</span></h1><p>Real-time data visualisation with D3 and Motion.</p></div>
      <div className="header-actions">
        <span className={`status-pill ${running ? "live" : "paused"}`}><span className="dot" />{running ? "Live simulation" : "Paused"}</span>
        <button className="button" onClick={() => setRunning(!running)}>{running ? "Ⅱ  Pause" : "▶  Resume"}</button>
      </div>
    </header>
    <section className="panel theme-controls" aria-label="Appearance">
      <div className="theme-group"><span className="theme-group-label">Theme</span><div className="segmented" role="group" aria-label="Theme mode">
        {themeModes.map(mode => <button key={mode} type="button" className={theme===mode?"active":""} aria-pressed={theme===mode} onClick={()=>setTheme(mode)}>{mode}</button>)}
      </div></div>
      <div className="theme-group"><span className="theme-group-label">Palette</span><div className="segmented" role="group" aria-label="Chart palette">
        {palettes.map(p => <button key={p} type="button" className={palette===p?"active":""} aria-pressed={palette===p} onClick={()=>setPalette(p)}>{paletteLabels[p]}</button>)}
      </div></div>
      <div className="theme-swatches" aria-hidden="true">{Array.from({length:5},(_,i)=><span key={i}/>)}</div>
    </section>
    <section className="demo-notice"><span>SIMULATED DATA</span> Engineering example only · Not intended for clinical or safety monitoring.</section>
    {(critical || missing) && <div role="alert" className="alert">{critical && <strong>Threshold reached · latest measurement ≥ {LIMIT} MBq. </strong>}{missing && <strong>Missing detector measurement. </strong>}Latest values are displayed without viewport animation.</div>}
    <section className="metrics" aria-label="Latest measurements">
      {CHANNELS.map(channel => {
        const value = latest[channel.id];
        const stats = summarize(visible, channel.id);
        return <article className="panel metric" key={channel.id}>
          <div className="metric-header"><span><span className="dot" style={{ background: channel.color }} />{channel.label}</span><span className={`small-tag ${value === null || value >= LIMIT ? "warning" : ""}`}>{value === null ? "Missing" : value >= LIMIT ? "High" : "Normal"}</span></div>
          <div className={`metric-value ${value !== null && value >= LIMIT ? "warning-text" : ""}`}>{formatValue(value)} <span>MBq</span></div>
          <div className="metric-caption">Window mean <strong>{formatValue(stats.mean)} MBq</strong></div>
          <Sparkline samples={visible} channel={channel.id} color={channel.color} animated={animated} />
        </article>;
      })}
      <article className="panel metric system-metric"><div className="metric-header">Window status<span className="small-tag">{range}s</span></div>
        <div className={`metric-value ${breaches ? "warning-text" : ""}`}>{breaches}<span> breaches</span></div>
        <div className="metric-caption">Threshold: {LIMIT} MBq · inclusive</div>
        <div className="window-status"><span>Samples retained</span><strong>{history.length}</strong></div><div className="window-status"><span>Latest sample (UTC)</span><strong>{formatTime(latest.timestamp)}</strong></div>
      </article>
    </section>
    <section className="panel trend-panel">
      <div className="panel-header"><div><div className="eyebrow">01 / TIME SERIES</div><h2>Activity trend</h2><p>Two detectors · 1 Hz simulated stream · simulated UTC</p></div>
        <div className="chart-controls"><div className="segmented" aria-label="Chart mode" role="group">{(["line", "area"] as const).map(item => <button key={item} aria-pressed={mode === item} className={mode === item ? "active" : ""} onClick={() => setMode(item)}>{item}</button>)}</div>
          <div className="segmented" aria-label="Time window" role="group">{([30, 60, 120] as const).map(item => <button key={item} aria-pressed={range === item} className={range === item ? "active" : ""} onClick={() => setRange(item)}>{item}s</button>)}</div></div></div>
      <div className="legend">{CHANNELS.map(c => <button className={`legend-item ${channels.includes(c.id) ? "" : "muted"}`} key={c.id} aria-pressed={channels.includes(c.id)} disabled={channels.length === 1 && channels.includes(c.id)} onClick={() => toggleChannel(c.id)}><span className="dot" style={{ background: c.color }} />{c.label}</button>)}<span className="limit-legend"><span />Threshold</span></div>
      <TimeSeriesChart samples={history} range={range} mode={mode} channels={channels} animated={animated} />
    </section>
    <section className="bottom-grid">
      <article className="panel detail-panel"><div className="eyebrow">02 / COMPARISON</div><h2>Detector statistics</h2><p>Actual mean and maximum · selected {range}s window</p><ComparisonChart samples={visible} animated={animated && !critical && !missing} /></article>
      <article className="panel detail-panel"><div className="eyebrow">03 / PLAYGROUND</div><h2>Simulation controls</h2><p>Explore updates, missing data and motion behaviour.</p>
        <div className="control-row"><div><strong>Presentation motion</strong><small>{reducedMotion ? "OS reduced-motion preference overrides this setting." : "Animate viewport scrolling and chart transitions."}</small></div>
          <button role="switch" aria-checked={motionEnabled} aria-label="Presentation motion" className={`switch ${motionEnabled ? "on" : ""}`} onClick={() => setMotionEnabled(v => !v)}><motion.span layout transition={{ duration: animated ? 0.18 : 0 }} /></button></div>
        <div className="control-row"><div><strong>Threshold violation</strong><small>Inject a 104 MBq reading on detector A.</small></div><button className="button danger-button" onClick={() => add("spike")}>Inject spike</button></div>
        <div className="control-row"><div><strong>Missing measurement</strong><small>Insert a null value to break the plotted line.</small></div><button className="button" onClick={() => add("gap")}>Inject gap</button></div>
        <div className="control-row"><div><strong>Sample stream</strong><small>Step manually, or reset the simulated history.</small></div><div className="button-group"><button className="button" onClick={() => add()}>Step</button><button className="button" onClick={reset}>Reset</button></div></div>
        <div className="note"><strong>Data integrity</strong><p>Recorded values are never changed by animation. Straight lines connect available samples; no synthetic measurements are created. The time viewport can ease for 240 ms; critical and missing readings snap immediately. Statistical bar geometry is decorative; labels and tables show actual values.</p></div>
      </article>
    </section>
    <Gallery animated={animated} />
    <footer><span>D3 · Motion · React · TypeScript</span><span>SVG rendering / Local simulation</span></footer>
  </main>;
}
