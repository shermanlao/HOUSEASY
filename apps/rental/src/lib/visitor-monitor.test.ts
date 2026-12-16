import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deviceWhere } from '@/lib/visitor-analytics-query';

describe('visitor analytics SQL filters', () => {
  it('deviceWhere mobile matches phone and tablet hints', () => {
    const clause = deviceWhere('mobile');
    assert.ok(clause?.OR);
    assert.equal(clause?.OR?.length, 2);
  });

  it('deviceWhere desktop includes unknown hints', () => {
    const clause = deviceWhere('desktop');
    assert.ok(clause?.OR?.some((part) => 'deviceHint' in part && part.deviceHint === null));
  });

  it('deviceWhere all is undefined', () => {
    assert.equal(deviceWhere('all'), undefined);
  });
});