import { describe, expect, it } from 'vitest';
import { HOW_TO_PLAY } from './onboarding';

describe('in-game onboarding copy', () => {
  it('explains every rule a first-time player needs on the title and help screens', () => {
    const copy = HOW_TO_PLAY.map(line => line.text).join(' ').replace(/\s+/g, ' ');

    expect(copy).toMatch(/space \/ tap/i);
    expect(copy).toMatch(/glowing ▶ right-swing targets/i);
    expect(copy).toMatch(/blue.*together/i);
    expect(copy).toMatch(/orange.*opposite/i);
    expect(copy).toMatch(/4 seconds.*lock a gear/i);
    expect(copy).toMatch(/12 gears.*midnight/i);
    expect(copy).toMatch(/lose: 3 strikes end the shift/i);
  });
});
