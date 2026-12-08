import { Schema, Stream } from "effect";
import { Subscription, UiSchema } from "effect/ui";
import { Html, HtmlSubscription } from "effect/ui/html";
import { CHANNELS, LIMIT, appendSample, seedSamples, simulateSample, summarize, samplesInRange, formatValue, formatTime } from "./data/model";
import type { SampleKind } from "./data/model";
import { SampleSchema, RangeSchema, ModeSchema, ChannelSchema } from "./schemas";
import { DrawChart } from "./charts/DrawChart";
import { GalleryChart } from "./gallery/GalleryChart";
import { charts } from "./gallery/geometry";
import { defaultTheme, themeModes, palettes, paletteLabels } from "./theme/settings";
const ThemeSchema = Schema.Literals(themeModes);
const PaletteSchema = Schema.Literals(palettes);

const Model = Schema.Struct({
  history: Schema.Array(SampleSchema),
  running: Schema.Boolean,
  range: RangeSchema,
  mode: ModeSchema,
  channels: Schema.Array(ChannelSchema),
  motionEnabled: Schema.Boolean,
  reducedMotion: Schema.Boolean,
  gallerySeed: Schema.Number,
  theme: ThemeSchema,
  palette: PaletteSchema
});
type Model = typeof Model.Type;

export const Message = UiSchema.TaggedEnum({
  Tick: {},
  ToggleRunning: {},
  SetRange: { range: RangeSchema },
  SetMode: { mode: ModeSchema },
  ToggleChannel: { channel: ChannelSchema },
  ToggleMotion: {},
  ReducedMotionChanged: { reduced: Schema.Boolean },
  InjectSpike: {},
  InjectGap: {},
  Step: {},
  Reset: {},
  UpdateGallery: {},
  SetTheme: { theme: ThemeSchema },
  SetPalette: { palette: PaletteSchema }
});

// No Date.now or Math.random in update/view.
function ariaBoolean(value: boolean): "true" | "false" {
  return value ? "true" : "false";
}

// Pure deterministic generator: initial seed and each timestamp determine the jitter.
function randomFor(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function advance(model: Model, kind: SampleKind = "normal"): Model {
  const timestamp = model.history[model.history.length - 1].timestamp + 1000;
  return { ...model, history: appendSample(model.history, simulateSample(timestamp, kind, randomFor(timestamp))) };
}

export const Dashboard = Html.component({
  name: "MotionLabEffectDashboard",
  props: Schema.Struct({ start: Schema.Number }),
  model: Model,
  message: Message
}).make({
  init: ($) => ({
    history: seedSamples($.props.start, 180, randomFor($.props.start)),
    running: true,
    range: 60,
    mode: "area",
    channels: ["a", "b"],
    motionEnabled: true,
    reducedMotion: true,
    gallerySeed: 1,
    theme: defaultTheme.mode,
    palette: defaultTheme.palette
  }),
  update: {
    SetTheme: ($, { theme }) => $.evolve({ theme }),
    SetPalette: ($, { palette }) => $.evolve({ palette }),
    UpdateGallery: ($) => $.evolve({ gallerySeed: $.model.gallerySeed + 1 }),
    Tick: ($) => $.model.running ? advance($.model) : $.model,
    ToggleRunning: ($) => $.evolve({ running: !$.model.running }),
    SetRange: ($, { range }) => $.evolve({ range }),
    SetMode: ($, { mode }) => $.evolve({ mode }),
    ToggleChannel: ($, { channel }) => {
      const current = $.model.channels;
      if (current.includes(channel)) {
        return current.length === 1 ? $.model : $.evolve({ channels: current.filter(c => c !== channel) });
      }
      return $.evolve({ channels: [...current, channel] });
    },
    ToggleMotion: ($) => $.evolve({ motionEnabled: !$.model.motionEnabled }),
    ReducedMotionChanged: ($, { reduced }) => $.evolve({ reducedMotion: reduced }),
    InjectSpike: ($) => advance($.model, "spike"),
    InjectGap: ($) => advance($.model, "gap"),
    Step: ($) => advance($.model),
    Reset: ($) => $.evolve({ history: seedSamples($.props.start, 180, randomFor($.props.start)) })
  },
  subscriptions: ({ model }) => [
    model.running && Subscription.make("clock", Stream.tick("1 second").pipe(Stream.as(Message.Tick()))),
    HtmlSubscription.onMediaQuery("(prefers-reduced-motion: reduce)", reduced => Message.ReducedMotionChanged({ reduced }))
  ],
  view: (h, model) => {
    const latest = model.history[model.history.length - 1];
    const visible = samplesInRange(model.history, latest.timestamp - model.range * 1000, latest.timestamp);
    const critical = CHANNELS.some(c => latest[c.id] !== null && latest[c.id]! >= LIMIT);
    const missing = CHANNELS.some(c => latest[c.id] === null);
    const animated = model.motionEnabled && !model.reducedMotion;
    const breaches = CHANNELS.reduce((n, c) => n + summarize(visible, c.id).breaches, 0);
    const chartArgs = { samples: model.history, range: model.range, mode: model.mode, channels: model.channels, animated };
    const dot = (color: string) => h.span.class("dot").attr("style", "background:" + color);
    const button = (label: string, message: typeof Message.Type, className = "button") =>
      h.button.class(className).attr("type", "button").on("click", message).children(label);

    return h.main.class("dashboard").attr("data-theme", model.theme).attr("data-palette", model.palette).children(
      h.header.class("page-header").children(
        h.div(
          h.div.class("eyebrow").children(h.span.class("brand-mark").children("◈"), " MOTION LAB / EFFECT UI"),
          h.h1("Activity monitoring", h.span.class("title-dot").children(".")),
          h.p("Real-time data visualisation with D3 and Motion.")
        ),
        h.div.class("header-actions").children(
          h.span.class("status-pill " + (model.running ? "live" : "paused")).children(model.running ? "● Live simulation" : "○ Paused"),
          button(model.running ? "Ⅱ Pause" : "▶ Resume", Message.ToggleRunning())
        )
      ),
      h.section.class("panel theme-controls").attr("aria-label","Appearance").children(
        h.div.class("theme-group").children(h.span.class("theme-group-label").children("Theme"),
          h.div.class("segmented").attr("role","group").attr("aria-label","Theme mode").children(
            ...themeModes.map(theme=>h.button.class(model.theme===theme?"active":"").attr("type","button").attr("aria-pressed",ariaBoolean(model.theme===theme)).on("click",Message.SetTheme({theme})).children(theme))
          )),
        h.div.class("theme-group").children(h.span.class("theme-group-label").children("Palette"),
          h.div.class("segmented").attr("role","group").attr("aria-label","Chart palette").children(
            ...palettes.map(palette=>h.button.class(model.palette===palette?"active":"").attr("type","button").attr("aria-pressed",ariaBoolean(model.palette===palette)).on("click",Message.SetPalette({palette})).children(paletteLabels[palette]))
          )),
        h.div.class("theme-swatches").attr("aria-hidden","true").children(...Array.from({length:5},()=>h.span()))
      ),
      h.div.class("demo-notice").children(h.span("SIMULATED DATA"), "Engineering example only · Not intended for clinical or safety monitoring."),
      critical || missing ? h.div.class("alert").attr("role", "alert").children(
        critical ? "Threshold reached · latest measurement ≥ 80 MBq. " : "",
        missing ? "Missing detector measurement. " : "",
        "Latest values displayed without viewport animation."
      ) : "",
      h.section.class("metrics").attr("aria-label", "Latest measurements").children(
        ...CHANNELS.map(c => {
          const value = latest[c.id], stats = summarize(visible, c.id);
          const warning = value === null || value >= LIMIT;
          return h.article.class("panel metric").children(
            h.div.class("metric-header").children(
              h.span(dot(c.color), c.label),
              h.span.class("small-tag" + (warning ? " warning" : "")).children(value === null ? "Missing" : value >= LIMIT ? "High" : "Normal")
            ),
            h.div.class("metric-value" + (value !== null && value >= LIMIT ? " warning-text" : "")).children(formatValue(value), " ", h.span("MBq")),
            h.div.class("metric-caption").children("Window mean ", h.strong(formatValue(stats.mean) + " MBq")),
            h.div.onMount(DrawChart({ ...chartArgs, kind: c.id === "a" ? "spark-a" : "spark-b" })).children()
          );
        }),
        h.article.class("panel metric system-metric").children(
          h.div.class("metric-header").children("Window status", h.span.class("small-tag").children(model.range + "s")),
          h.div.class("metric-value" + (breaches ? " warning-text" : "")).children(String(breaches), h.span(" breaches")),
          h.div.class("metric-caption").children("Threshold: 80 MBq · inclusive"),
          h.div.class("window-status").children(h.span("Samples retained"), h.strong(String(model.history.length))),
          h.div.class("window-status").children(h.span("Latest sample (UTC)"), h.strong(formatTime(latest.timestamp)))
        )
      ),
      h.section.class("panel trend-panel").children(
        h.div.class("panel-header").children(
          h.div(h.div.class("eyebrow").children("01 / TIME SERIES"), h.h2("Activity trend"), h.p("Two detectors · 1 Hz simulated stream · simulated UTC")),
          h.div.class("chart-controls").children(
            h.div.class("segmented").attr("role", "group").attr("aria-label", "Chart mode").children(
              ...(["line", "area"] as const).map(mode => h.button.class(model.mode === mode ? "active" : "").attr("aria-pressed", ariaBoolean(model.mode === mode)).on("click", Message.SetMode({ mode })).children(mode))
            ),
            h.div.class("segmented").attr("role", "group").attr("aria-label", "Time window").children(
              ...([30, 60, 120] as const).map(range => h.button.class(model.range === range ? "active" : "").attr("aria-pressed", ariaBoolean(model.range === range)).on("click", Message.SetRange({ range })).children(range + "s"))
            )
          )
        ),
        h.div.class("legend").children(
          ...CHANNELS.map(c => h.button.class("legend-item" + (model.channels.includes(c.id) ? "" : " muted")).attr("aria-pressed", ariaBoolean(model.channels.includes(c.id))).on("click", Message.ToggleChannel({ channel: c.id })).children(dot(c.color), c.label)),
          h.span.class("limit-legend").children(h.span(), "Threshold")
        ),
        h.div.class("time-series").onMount(DrawChart({ ...chartArgs, kind: "trend" })).children()
      ),
      h.section.class("bottom-grid").children(
        h.article.class("panel detail-panel").children(
          h.div.class("eyebrow").children("02 / COMPARISON"),
          h.h2("Detector statistics"),
          h.p("Actual mean and maximum · selected " + model.range + "s window"),
          h.div.onMount(DrawChart({ ...chartArgs, kind: "comparison" })).children(),
          h.table.class("stats-table").children(
            h.thead(h.tr(h.th("Detector"), h.th("Mean"), h.th("Max"), h.th("Missing"))),
            h.tbody(...CHANNELS.map(c => {
              const stats = summarize(visible, c.id);
              return h.tr(h.th.attr("scope", "row").children(dot(c.color), c.label), h.td(formatValue(stats.mean)), h.td(formatValue(stats.max)), h.td(String(stats.missing)));
            }))
          )
        ),
        h.article.class("panel detail-panel").children(
          h.div.class("eyebrow").children("03 / PLAYGROUND"), h.h2("Simulation controls"),
          h.p("Explore updates, missing data and motion behaviour."),
          h.div.class("control-row").children(
            h.div(h.strong("Presentation motion"), h.small(model.reducedMotion ? "OS reduced-motion preference overrides this setting." : "Animate viewport scrolling and chart transitions.")),
            h.button.class("switch" + (model.motionEnabled ? " on" : "")).attr("role", "switch").attr("aria-checked", ariaBoolean(model.motionEnabled)).attr("aria-label", "Presentation motion").on("click", Message.ToggleMotion()).children(h.span())
          ),
          h.div.class("control-row").children(h.div(h.strong("Threshold violation"), h.small("Inject a 104 MBq reading on detector A.")), button("Inject spike", Message.InjectSpike(), "button danger-button")),
          h.div.class("control-row").children(h.div(h.strong("Missing measurement"), h.small("Insert a null value to break the plotted line.")), button("Inject gap", Message.InjectGap())),
          h.div.class("control-row").children(h.div(h.strong("Sample stream"), h.small("Step manually, or reset the simulated history.")), h.div.class("button-group").children(button("Step", Message.Step()), button("Reset", Message.Reset()))),
          h.div.class("note").children(h.strong("Data integrity"), h.p("Recorded values are never changed by animation. Critical and missing readings snap immediately. Statistical bar geometry is decorative; labels and tables show actual values."))
        )
      ),
      h.section.class("gallery").attr("aria-label","Chart gallery").children(
        h.div.class("panel-header gallery-heading").children(
          h.div(h.div.class("eyebrow").children("04 / CHART GALLERY"),h.h2("Visualisation catalogue"),
            h.p("16 additional chart types · synthetic dataset "+model.gallerySeed+" · same seed in both applications")),
          button("Update all charts",Message.UpdateGallery())
        ),
        h.p.class("gallery-note").children("Hover over chart marks for values where available. Transitions are illustrative, not live readings; the control chart always updates immediately. Use Presentation motion above to disable animations."),
        h.div.class("gallery-grid").children(...charts.map(([id,title,description])=>h.article.class("panel gallery-card").children(
          h.h3(title),h.p(description),h.div.onMount(GalleryChart({id,seed:model.gallerySeed,animated})).children()
        )))
      ),
      h.footer(h.span("D3 · Motion · Effect UI · TypeScript"), h.span("SVG rendering / Local simulation"))
    );
  }
});
