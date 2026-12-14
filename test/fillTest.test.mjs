import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrationFromFillTest } from '../src/lib/calibration.mjs';

test('la prueba de llenado ajusta en la dirección correcta', () => {
  assert.equal(calibrationFromFillTest(360, 20000, 16700), 431);
  assert.equal(calibrationFromFillTest(360, 20000, 20000), 360);
  assert.equal(calibrationFromFillTest(430, 20000, 21000), 410);
  assert.equal(calibrationFromFillTest(360, 10000, 8400), 429);
});

test('rechaza mediciones vacías o absurdas', () => {
  assert.throws(() => calibrationFromFillTest(360, 20000, ''), /mililitros/);
  assert.throws(() => calibrationFromFillTest(360, 20000, 0));
  assert.throws(() => calibrationFromFillTest(360, 20000, 5000), /se aleja/);
  assert.throws(() => calibrationFromFillTest(0, 20000, 18000));
});
