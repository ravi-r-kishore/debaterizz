import { cleanup, render } from '@testing-library/react';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { Art } from './Art';
import { CoverBanner } from './CoverBanner';
import { artFiles, artNames, DEFAULT_COVER, motionCover } from './artMap';

afterEach(cleanup);

/** Reads width and height from a WebP (VP8, VP8L or VP8X) header, or a JPEG SOF marker. */
function imageSize(path: string): [number, number] {
  const b = readFileSync(path);
  if (b.subarray(0, 4).toString() === 'RIFF') {
    const kind = b.subarray(12, 16).toString();
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    const bits = b.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  let i = 2;
  while (i < b.length) {
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error('no size found');
}

describe('image map', () => {
  it('maps every file in the inventory', () => {
    expect(artNames.length).toBe(17);
  });
  it.each(artNames)('%s exists, has the stated size and is within its byte limit', (name) => {
    const a = artFiles[name];
    const path = `public${a.src}`;
    expect(existsSync(path), path).toBe(true);
    expect(imageSize(path)).toEqual([a.width, a.height]);
    const limit = a.src.endsWith('.jpg') ? 300_000 : 150_000;
    expect(statSync(path).size).toBeLessThan(limit);
  });
});

describe('Art', () => {
  it('renders a decorative image with width, height, async decoding and lazy loading', () => {
    const { container } = render(<Art name="step-pick" />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('alt')).toBe('');
    expect(img.getAttribute('src')).toBe('/images/step-pick.webp');
    expect(img.getAttribute('width')).toBe('512');
    expect(img.getAttribute('height')).toBe('512');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('fetchpriority')).toBeNull();
  });
  it('only a priority image is eager, with high fetch priority', () => {
    const { container } = render(
      <>
        <Art name="hero-desktop" priority />
        <Art name="motion-zoos" />
        <Art name="cta-band" />
      </>,
    );
    const imgs = [...container.querySelectorAll('img')];
    expect(imgs.map((i) => i.getAttribute('loading'))).toEqual([null, 'lazy', 'lazy']);
    expect(imgs.map((i) => i.getAttribute('fetchpriority'))).toEqual(['high', null, null]);
    for (const i of imgs) {
      expect(i.getAttribute('width')).toBeTruthy();
      expect(i.getAttribute('height')).toBeTruthy();
    }
  });
  it('passes a class name through', () => {
    const { container } = render(<Art name="step-prep" className="rounded-lg" />);
    expect(container.querySelector('img')!.className).toBe('rounded-lg');
  });
});

describe('motionCover', () => {
  it.each([
    ['Technology', 'motion-social-media'],
    ['Social media', 'motion-social-media'],
    ['Education', 'motion-homework'],
    ['Homework', 'motion-homework'],
    ['Animals', 'motion-zoos'],
    ['Environment', 'motion-zoos'],
    ['Politics', 'motion-voting'],
    ['Voting', 'motion-voting'],
    ['Exams', 'motion-exams'],
    ['AI', 'motion-ai-school'],
  ])('%s gets %s', (category, cover) => expect(motionCover(category)).toBe(cover));
  it.each([null, undefined, '', 'Sport', 'zzz'])('unknown category %s gets the default cover', (c) => {
    expect(motionCover(c)).toBe(DEFAULT_COVER);
    expect(DEFAULT_COVER).toBe('hero-desktop');
  });
});

describe('CoverBanner', () => {
  it('keeps the whole picture on wider screens and crops only a little on phones', () => {
    const { container } = render(<CoverBanner category="Economics & Business" />);
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('/images/hero-desktop.webp');
    expect(img.className).toContain('aspect-[2/1]');
    expect(img.className).toContain('md:object-contain');
    expect(img.className).not.toMatch(/(^| )h-(24|32)( |$)/);
  });
  it('uses the motion cover for a known category', () => {
    const { container } = render(<CoverBanner category="Education" />);
    expect(container.querySelector('img')!.getAttribute('src')).toBe('/images/motion-homework.webp');
  });
});
