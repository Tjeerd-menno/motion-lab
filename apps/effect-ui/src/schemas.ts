import { Schema } from "effect";
export const SampleSchema = Schema.Struct({
  timestamp: Schema.Number,
  a: Schema.NullOr(Schema.Number),
  b: Schema.NullOr(Schema.Number)
});
export const RangeSchema = Schema.Literals([30, 60, 120]);
export const ChannelSchema = Schema.Literals(["a", "b"]);
export const ModeSchema = Schema.Literals(["line", "area"]);
