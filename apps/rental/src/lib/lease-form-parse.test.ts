import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseCr109Status, parseRentDueDay, parseStampDutyStatus } from '@/lib/lease-form-parse';

describe('lease form parse', () => {
  it('parseRentDueDay returns null when blank', () => {
    assert.equal(parseRentDueDay(null), null);
    assert.equal(parseRentDueDay(''), null);
    assert.equal(parseRentDueDay('   '), null);
  });

  it('parseRentDueDay clamps valid day', () => {
    assert.equal(parseRentDueDay('1'), 1);
    assert.equal(parseRentDueDay('31'), 31);
    assert.equal(parseRentDueDay('99'), 31);
  });

  it('parseStampDutyStatus distinguishes blank vs not_started', () => {
    assert.equal(parseStampDutyStatus(''), null);
    assert.equal(parseStampDutyStatus(null), null);
    assert.equal(parseStampDutyStatus('not_started'), 'not_started');
    assert.equal(parseStampDutyStatus('stamped'), 'stamped');
  });

  it('parseCr109Status distinguishes blank vs not_started', () => {
    assert.equal(parseCr109Status(''), null);
    assert.equal(parseCr109Status(null), null);
    assert.equal(parseCr109Status('not_started'), 'not_started');
    assert.equal(parseCr109Status('submitted'), 'submitted');
  });
});