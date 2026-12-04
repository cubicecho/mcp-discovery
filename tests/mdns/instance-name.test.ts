import { describe, expect, it } from 'vitest';
import { assertInstanceName, fitInstanceName } from '../../src/mdns/instance-name.ts';

const MAX_BYTES = 63;

describe('fitInstanceName', () => {
  it('keeps a name that fits', () => {
    expect(fitInstanceName('MCP Router on nas')).toBe('MCP Router on nas');
  });

  it('shortens a long name to 63 bytes, ending in a hash that keeps names that start alike apart', () => {
    const base = `MCP Router on nas: w/${'a'.repeat(60)}`;
    const one = fitInstanceName(`${base}-one`);
    const two = fitInstanceName(`${base}-two`);
    expect(Buffer.byteLength(one)).toBe(MAX_BYTES);
    expect(one).toMatch(/^MCP Router on nas: w\/a+~[0-9a-f]{6}$/);
    expect(one).not.toBe(two);
    expect(fitInstanceName(`${base}-one`)).toBe(one);
  });

  it('counts bytes, not characters, and never cuts inside one', () => {
    const fitted = fitInstanceName(`Skills on ${'é'.repeat(40)}`);
    expect(Buffer.byteLength(fitted)).toBeLessThanOrEqual(MAX_BYTES);
    expect(fitted).not.toContain('�');
    expect(() => assertInstanceName(fitted)).not.toThrow();
  });
});

describe('assertInstanceName', () => {
  it.each(['', 'x'.repeat(MAX_BYTES + 1), 'é'.repeat(32)])('refuses "%s"', (name) => {
    expect(() => assertInstanceName(name)).toThrow(/must be 1 to 63/);
  });
});
