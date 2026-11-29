// The tiles of "Let's play" (data/stories.js) and their drawings in public/resources/play.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAYABLE, STORIES } from '../src/data/stories';

const playImage = (tile) => resolve(`public/resources/play/${tile}.png`);   // npm test runs in frontend/

describe("Let's play tiles", () => {
  it('has a drawing for every tile', () => {
    for (const story of STORIES) expect(existsSync(playImage(story.tile)), story.tile).toBe(true);
  });

  it('has a colour for every tile', () => {
    for (const story of STORIES) expect(story.color, story.tile).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('has the title and text of every playable story in both languages', () => {
    for (const story of PLAYABLE) {
      for (const lang of ['en', 'it']) {
        expect(story.title[lang]).toBeTruthy();
        expect(story.text[lang]).toBeTruthy();
      }
    }
  });

  it('keeps the drawings inside their tile', () => {
    for (const story of STORIES.filter((s) => s.art)) {
      const [top, height] = story.art;
      expect(top + height).toBeLessThanOrEqual(story.box[3]);
    }
  });

  it('has the closed door as the story that can be played', () => {
    expect(PLAYABLE.map((s) => s.id)).toContain('the_closed_door');
  });
});
