// "Let's play": the tiles, which one can be opened, and the texts in both languages.
import { describe, expect, it, vi } from 'vitest';
import StoryPicker from '../src/components/StoryPicker';
import { PLAYABLE, STORIES } from '../src/data/stories';
import { click, render, textOf } from './render';

describe("Let's play", () => {
  it('shows every story as a tile, in order (for the entrance one after the other)', async () => {
    const page = await render(<StoryPicker onNavigate={() => {}} onPick={() => {}} />);
    const tiles = [...page.querySelectorAll('.picker-tile')];
    expect(tiles).toHaveLength(STORIES.length);
    tiles.forEach((tile, i) => {
      expect(tile.style.getPropertyValue('--i')).toBe(String(i + 1));
      expect(tile.querySelector('img').getAttribute('src')).toBe(`/resources/play/${STORIES[i].tile}.png`);
    });
  });

  it('gives each tile its colour (the drawings are transparent)', async () => {
    const page = await render(<StoryPicker onNavigate={() => {}} onPick={() => {}} />);
    const first = page.querySelector('.picker-tile');
    expect(first.style.background).toBeTruthy();
  });

  it('has the arrow only on the stories that can be played', async () => {
    const page = await render(<StoryPicker onNavigate={() => {}} onPick={() => {}} />);
    expect(page.querySelectorAll('.picker-tile.is-ready .picker-go')).toHaveLength(PLAYABLE.length);
    expect(page.querySelectorAll('.picker-tile.is-soon .picker-go')).toHaveLength(0);
    expect(page.querySelectorAll('.picker-tile.is-soon .picker-soon')).toHaveLength(STORIES.length - PLAYABLE.length);
  });

  it('opens the closed door, and nothing for the tiles that are coming soon', async () => {
    const onPick = vi.fn();
    const page = await render(<StoryPicker onNavigate={() => {}} onPick={onPick} />);
    await click(page.querySelector('.picker-tile.is-soon'));
    expect(onPick).not.toHaveBeenCalled();
    await click(page.querySelector('.picker-tile.is-ready'));
    expect(onPick).toHaveBeenCalledWith('the_closed_door');
  });

  it('is in Italian, with a smaller title for the longer words', async () => {
    const en = await render(<StoryPicker onNavigate={() => {}} onPick={() => {}} />);
    const it_ = await render(<StoryPicker language="it" onNavigate={() => {}} onPick={() => {}} />);
    const title = (page) => page.querySelector('.picker-title');
    expect(textOf(title(en))).toBe("Let'splay");
    expect(textOf(title(it_))).toBe('Giochiamoinsieme');
    expect(Number(title(en).style.getPropertyValue('--fit'))).toBe(1);
    expect(Number(title(it_).style.getPropertyValue('--fit'))).toBeLessThan(1);
    expect(it_.querySelector('.picker-tile.is-ready').getAttribute('aria-label')).toBe('La porta chiusa. Apri la storia');
    expect(textOf(it_.querySelector('.picker-soon'))).toBe('In arrivo');
    expect(textOf(it_)).toContain('Ogni piccolo tentativo conta.');
  });
});
