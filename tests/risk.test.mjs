import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildSteps, scorePlan } from '../src/risk.js';

describe('scorePlan', () => {
  it('never changes the official neighborhood HVI', () => {
    const score = scorePlan(3, ['age65', 'noAC', 'livesAlone']);
    assert.equal(score.hvi, 3);
    assert.equal(score.points, 5);
    assert.equal(score.combined, 8);
    assert.equal(score.tier, 'highest');
  });

  it('keeps a medium neighborhood in the planning band when no personal factors are set', () => {
    const score = scorePlan(3, []);
    assert.equal(score.tier, 'plan');
    assert.equal(score.combined, 3);
  });

  it('writes a concrete cool-place step when there is no air conditioning', () => {
    const score = scorePlan(3, ['noAC']);
    const steps = buildSteps(score, { name: 'Elmhurst Library (QPL)', when: 'Open now, 3 min walk' });
    assert.ok(steps[0].includes('Elmhurst Library (QPL)'));
    assert.ok(steps.some((s) => s.includes('911')));
  });
});
