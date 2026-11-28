import { hostSlug } from '@cubicecho/discovery-core';
import { describe, expect, it } from 'vitest';
import { createServerCard } from '../../src/card/server-card.ts';

describe('hostSlug (from discovery-core)', () => {
  it('makes a namespace a card name accepts', () => {
    const card = createServerCard({
      name: `io.github.cubicecho.test.${hostSlug('My_Box.lan')}/skills`,
      version: '1.0.0',
      description: 'Skills.',
    });
    expect(card.name).toBe('io.github.cubicecho.test.my-box/skills');
  });
});
