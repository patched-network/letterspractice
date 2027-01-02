import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { debugRoutes } from '../../router/debug';
import { parseMissingLetters, parseSpelling, parseWordSelection } from './exampleRoute';

describe('example routes', () => {
  it('missing letters: word and blanks', () => {
    expect(parseMissingLetters('box_2')).toEqual({ word: 'box', blanks: [2] });
    expect(parseMissingLetters('Cat_2_0')).toEqual({ word: 'cat', blanks: [0, 2] });
    for (const bad of ['box', 'box_3', 'box_', 'box_x', '_2']) expect(parseMissingLetters(bad), bad).toBeNull();
  });

  it('spelling: word and optional level', () => {
    expect(parseSpelling('box')).toEqual({ word: 'box' });
    expect(parseSpelling('box_0')).toEqual({ word: 'box', level: 0 });
    for (const bad of ['box_4', 'box_0_1', '']) expect(parseSpelling(bad), bad).toBeNull();
  });

  it('word selection: target and distractors', () => {
    expect(parseWordSelection('box_fox_fix')).toEqual({ target: 'box', distractors: ['fox', 'fix'] });
    for (const bad of ['box', 'box_', 'box_2']) expect(parseWordSelection(bad), bad).toBeNull();
  });

  it('the routes, short and long, with and without an example', () => {
    const router = createRouter({ history: createMemoryHistory(), routes: debugRoutes });
    for (const [short, long] of [
      ['ml', 'missing-letters'],
      ['sp', 'spelling'],
      ['ws', 'word-selection'],
      ['sw', 'sight-word-intro'],
    ]) {
      for (const path of [short, long]) {
        const name = `questions-${long}-debug`;
        expect(router.resolve(`/dbg/questions/${path}`).name).toBe(name);
        const hit = router.resolve(`/dbg/questions/${path}/box_2`);
        expect([hit.name, hit.params.example]).toEqual([name, 'box_2']);
      }
    }
  });
});
