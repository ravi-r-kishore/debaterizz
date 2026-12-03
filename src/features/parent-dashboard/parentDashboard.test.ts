import { describe, expect, it, vi } from 'vitest';
import { crc32, makeZip } from './zip';
import { deleteChild, exportChild, listChildren } from './api';

describe('zip', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
  it('writes a readable store-only archive', () => {
    const z = makeZip([{ name: 'a.txt', text: 'hi' }]);
    const v = new DataView(z.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    expect(v.getUint32(z.length - 22, true)).toBe(0x06054b50);
    expect(v.getUint16(z.length - 22 + 10, true)).toBe(1);
    expect(new TextDecoder().decode(z.slice(30, 35))).toBe('a.txt');
  });
});

describe('parent api', () => {
  it('lists children and maps refusals', async () => {
    const ok = { rpc: vi.fn().mockResolvedValue({ data: [{ child_id: 'c', display_name: 'A' }], error: null }) };
    expect((await listChildren(ok)).rows).toHaveLength(1);
    const no = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: '42501' } }) };
    expect((await listChildren(no)).result).toBe('not_allowed');
  });
  it('puts JSON and Markdown in the export zip', async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: { profile: { display_name: 'A' }, markdown: '# A' }, error: null }) };
    const out = await exportChild(db, 'c');
    expect(out.result).toBe('ok');
    const text = new TextDecoder().decode(out.zip!);
    expect(text).toContain('export.json');
    expect(text).toContain('README.md');
    expect(text).not.toContain('"markdown"');
  });
  it('does not call the server without the exact confirm word', async () => {
    const db = { rpc: vi.fn() };
    expect(await deleteChild(db, 'c', 'delete')).toBe('confirm');
    expect(db.rpc).not.toHaveBeenCalled();
    db.rpc.mockResolvedValue({ data: 'ok', error: null });
    expect(await deleteChild(db, 'c', 'DELETE')).toBe('ok');
  });
});
