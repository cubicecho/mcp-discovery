import { describe, expect, it } from 'vitest';
import { advertise } from '../../src/mdns/advertise.ts';

describe('advertise', () => {
  it('rejects, rather than throwing, when a path is not absolute', async () => {
    const advertisement = advertise({ name: 'nas', port: 3000, path: 'mcp' });
    await expect(advertisement).rejects.toThrow(/single "\/"/);
  });

  it('rejects a name longer than one DNS label', async () => {
    await expect(advertise({ name: 'x'.repeat(64), port: 3000 })).rejects.toThrow(/fitInstanceName/);
  });
});
