import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, before, after } from 'node:test';
import {
  isLeaseDocumentMime,
  saveLeaseDocument,
  saveLeaseUpload,
} from '@/lib/lease-uploads';

describe('lease uploads', () => {
  let prevDir: string | undefined;
  let tmpRoot: string;

  before(() => {
    prevDir = process.env.LEASE_UPLOAD_DIR;
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lease-upload-test-'));
    process.env.LEASE_UPLOAD_DIR = tmpRoot;
  });

  after(() => {
    if (prevDir === undefined) delete process.env.LEASE_UPLOAD_DIR;
    else process.env.LEASE_UPLOAD_DIR = prevDir;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('saveLeaseUpload rejects PDF for key photos', () => {
    const buf = Buffer.from('%PDF');
    const res = saveLeaseUpload({
      userId: 'u1',
      leaseId: 'l1',
      buffer: buf,
      mimeType: 'application/pdf',
    });
    assert.ok('error' in res);
  });

  it('saveLeaseDocument accepts image and PDF', () => {
    const img = saveLeaseDocument({
      leaseId: 'l1',
      buffer: Buffer.from('fake-png'),
      mimeType: 'image/png',
    });
    assert.ok(!('error' in img));
    const pdf = saveLeaseDocument({
      leaseId: 'l1',
      buffer: Buffer.from('%PDF-1.4'),
      mimeType: 'application/pdf',
    });
    assert.ok(!('error' in pdf));
  });

  it('saveLeaseDocument rejects unsupported type', () => {
    const res = saveLeaseDocument({
      leaseId: 'l1',
      buffer: Buffer.from('text'),
      mimeType: 'text/plain',
    });
    assert.ok('error' in res);
    assert.ok(isLeaseDocumentMime('image/jpeg'));
    assert.ok(!isLeaseDocumentMime('text/plain'));
  });
});