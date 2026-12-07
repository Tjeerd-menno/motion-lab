import { Effect, Schema, Stream } from "effect";
import { Component, Mount } from "effect/ui";
import { createChart } from "./chart";
import { SampleSchema, RangeSchema, ModeSchema, ChannelSchema } from "../schemas";

export const DrawChart = Mount.make("DrawChart", {
  args: {
    kind: Schema.Literals(["trend", "comparison", "spark-a", "spark-b"]),
    samples: Schema.Array(SampleSchema),
    range: RangeSchema,
    mode: ModeSchema,
    channels: Schema.Array(ChannelSchema),
    animated: Schema.Boolean
  }
}, (host: HTMLDivElement, _args, changes) =>
  Effect.gen(function* () {
    const chart = yield* Effect.sync(() => createChart(host));
    yield* Stream.runForEach(changes, args => Effect.sync(() => chart.update(args))).pipe(
      Effect.ensuring(Effect.sync(chart.dispose))
    );
    return Component.noop;
  })
);
