import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function isOwnPendingUpload(userId: string, storageKey: string): boolean {
  const pendingPrefix = `pending/${userId.replace(/[^a-zA-Z0-9._-]/g, '_')}/`;
  return storageKey.startsWith(pendingPrefix);
}

describe('lease attachment access (pending uploads)', () => {
  it('owner can read own pending key path', () => {
    const userId = 'user-abc';
    const key = `pending/${userId}/photo.jpg`;
    assert.equal(isOwnPendingUpload(userId, key), true);
  });

  it('another user cannot read foreign pending path', () => {
    const key = 'pending/user-abc/photo.jpg';
    assert.equal(isOwnPendingUpload('user-other', key), false);
  });
});