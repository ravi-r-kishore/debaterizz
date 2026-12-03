import { describe, expect, it, vi } from 'vitest';
import {
  addLink,
  applyEvent,
  failureFor,
  fetchPanel,
  listenPanel,
  parseLink,
  parseMessage,
  safeUrl,
  sendMessage,
  type ChatMessage,
  type SourceLink,
} from './chat';

const msg = (id: string): ChatMessage => ({ id, debate_id: 'd1', user_id: 'u', name: 'Asha', text: 'hi', at: 'x' });
const link: SourceLink = { id: 'l1', debate_id: 'd1', user_id: 'u', name: 'Asha', title: 'T', url: 'https://example.org/a', at: 'x' };

describe('safeUrl', () => {
  it('accepts plain https links only', () => {
    expect(safeUrl('https://example.org/a?b=1')).toBe(true);
    for (const bad of ['http://example.org', 'javascript:alert(1)', 'https://u:p@example.org', 'https://example.org/a b', 'data:text/html,x', 'https://localhost', 'nonsense', '']) {
      expect(safeUrl(bad), bad).toBe(false);
    }
  });
});

describe('parsing', () => {
  it('drops malformed rows and unsafe links', () => {
    expect(parseMessage(msg('a'))).toEqual(msg('a'));
    expect(parseMessage({ id: 1 })).toBeNull();
    expect(parseLink(link)).toEqual(link);
    expect(parseLink({ ...link, url: 'javascript:alert(1)' })).toBeNull();
  });
});

describe('applyEvent', () => {
  const empty = { messages: [], links: [] };
  it('adds once, removes on delete, keeps the newest 200', () => {
    let s = applyEvent(empty, { type: 'msg', message: msg('a') });
    s = applyEvent(s, { type: 'msg', message: msg('a') });
    expect(s.messages).toHaveLength(1);
    s = applyEvent(s, { type: 'del', id: 'a' });
    expect(s.messages).toHaveLength(0);
    for (let i = 0; i < 250; i++) s = applyEvent(s, { type: 'msg', message: msg('m' + i) });
    expect(s.messages).toHaveLength(200);
    expect(s.messages[199]?.id).toBe('m249');
  });
  it('adds and removes links', () => {
    let s = applyEvent(empty, { type: 'link', link });
    expect(s.links).toHaveLength(1);
    s = applyEvent(s, { type: 'unlink', id: 'l1' });
    expect(s.links).toHaveLength(0);
  });
});

describe('failureFor', () => {
  it('maps database errors', () => {
    expect(failureFor({ code: '42501' })).toBe('refused');
    expect(failureFor({ code: 'P0001', message: 'slow mode is on: wait a few seconds' })).toBe('slow');
    expect(failureFor({ code: 'P0001', message: 'that message uses a word we do not allow' })).toBe('filtered');
    expect(failureFor({ code: 'P0001', message: 'too many messages in a minute' })).toBe('tooMany');
    expect(failureFor({ code: 'P0001', message: 'chat is only open while the debate is live' })).toBe('closed');
    expect(failureFor({ code: '23514' })).toBe('badLink');
    expect(failureFor({ code: 'XX000' })).toBe('error');
  });
});

describe('rpc wrappers', () => {
  it('rejects an unsafe link without calling the server', async () => {
    const db = { rpc: vi.fn() } as never;
    expect(await addLink('d1', 'x', 'http://example.org', db)).toEqual({ ok: false, reason: 'badLink' });
    expect((db as { rpc: ReturnType<typeof vi.fn> }).rpc).not.toHaveBeenCalled();
  });
  it('sends and fetches', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [msg('a')], error: null });
    expect(await sendMessage('d1', 'hi', { rpc } as never)).toEqual({ ok: true });
    expect((await fetchPanel('d1', { rpc } as never)).messages).toHaveLength(1);
    const bad = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: 'P0001', message: 'slow mode is on' } }) } as never;
    expect(await sendMessage('d1', 'hi', bad)).toEqual({ ok: false, reason: 'slow' });
  });
});

describe('listenPanel', () => {
  it('turns broadcasts into events, ignores other debates, and stops', () => {
    const handlers: Record<string, (m: { payload: unknown }) => void> = {};
    const ch = {
      on: (_t: 'broadcast', f: { event: string }, cb: (m: { payload: unknown }) => void) => {
        handlers[f.event] = cb;
        return ch;
      },
      subscribe: vi.fn(),
    };
    const removeChannel = vi.fn();
    const name = vi.fn(() => ch);
    const events: unknown[] = [];
    const stop = listenPanel('d1', (e) => events.push(e), undefined, { channel: name, removeChannel } as never);
    expect(name).toHaveBeenCalledWith('debate:d1:chat', { config: { private: true } });
    handlers.msg?.({ payload: msg('a') });
    handlers.msg?.({ payload: { ...msg('b'), debate_id: 'other' } });
    handlers.del?.({ payload: { id: 'a', debate_id: 'd1' } });
    handlers.del?.({ payload: { id: 'z', debate_id: 'other' } });
    handlers.link?.({ payload: { ...link, url: 'javascript:1' } });
    expect(events).toEqual([{ type: 'msg', message: msg('a') }, { type: 'del', id: 'a' }]);
    stop();
    expect(removeChannel).toHaveBeenCalled();
  });
});
