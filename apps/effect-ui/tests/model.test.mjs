import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendSample, seedSamples, simulateSample, summarize, nearestSample, samplesInRange, samplesForPlot, LIMIT } from '../src/data/model.ts';
const sample = (timestamp, a = 10, b = 20) => ({ timestamp, a, b });
test('seed uses ordered one-second timestamps', () => {
  const samples = seedSamples(20_300, 3, () => .5);
  assert.deepEqual(samples.map(s => s.timestamp), [18000, 19000, 20000]);
});
test('append caps history and does not mutate prior array', () => {
  const history = [sample(1), sample(2)];
  assert.deepEqual(appendSample(history, sample(3), 2).map(s => s.timestamp), [2,3]);
  assert.equal(history.length, 2);
});
test('rejects duplicate timestamps, invalid capacity and invalid measurement', () => {
  assert.throws(() => appendSample([sample(1)], sample(1)), RangeError);
  assert.throws(() => appendSample([], sample(1), 0), RangeError);
  assert.throws(() => appendSample([], sample(1, NaN)), RangeError);
});
test('inclusive time range and plot boundary neighbours', () => {
  const history = [0,1,2,3,4].map(t => sample(t));
  assert.deepEqual(samplesInRange(history,1,3).map(s => s.timestamp), [1,2,3]);
  assert.deepEqual(samplesForPlot(history,1,3).map(s => s.timestamp), [0,1,2,3,4]);
});
test('nearest sample clamps outside range and chooses earlier on tie', () => {
  const history = [sample(10),sample(20),sample(30)];
  assert.equal(nearestSample(history, 25).timestamp,20);
  assert.equal(nearestSample(history, 99).timestamp,30);
  assert.equal(nearestSample(history, -1).timestamp,10);
  assert.equal(nearestSample([], 0),undefined);
});
test('statistics ignore missing values and threshold is inclusive', () => {
  assert.deepEqual(summarize([sample(1,40),sample(2,LIMIT),sample(3,null)],'a'), {count:2, missing:1,mean:60,max:80,breaches:1});
  assert.deepEqual(summarize([sample(1,null)],'a'), {count:0,missing:1,mean:null,max:null,breaches:0});
});
test('simulator injects spike and missing measurement', () => {
  assert.equal(simulateSample(1000,'spike').a,104);
  assert.equal(simulateSample(1000,'gap').a,null);
});
