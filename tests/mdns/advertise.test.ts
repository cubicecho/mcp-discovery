import { describe, expect, it } from 'vitest';
import { advertise, announcedRecord } from '../../src/mdns/advertise.ts';
import { DEFAULT_ENDPOINT_PATH } from '../../src/mdns/txt-record.ts';

describe('advertise', () => {
  it('rejects, rather than throwing, when a path is not absolute', async () => {
    const advertisement = advertise({ name: 'nas', port: 3000, path: 'mcp' });
    await expect(advertisement).rejects.toThrow(/single "\/"/);
  });

  it('rejects a name longer than one DNS label', async () => {
    await expect(advertise({ name: 'x'.repeat(64), port: 3000 })).rejects.toThrow(/fitInstanceName/);
  });

  it('rejects a name with a dot, which would go on the wire as a dash', async () => {
    await expect(advertise({ name: 'Skills on nas.lan', port: 3000 })).rejects.toThrow(/dot/);
  });
});

describe('announcedRecord', () => {
  it('fills in the defaults for what the options leave out', () => {
    expect(announcedRecord({ name: 'nas', port: 3000 })).toEqual({
      path: DEFAULT_ENDPOINT_PATH,
      tls: false,
      requiredHeaders: [],
    });
  });

  it('keeps what the options set', () => {
    const record = { path: '/skills', tls: true, requiredHeaders: ['X-Api-Key'] };
    expect(announcedRecord({ name: 'nas', port: 3000, ...record })).toEqual(record);
  });
});
