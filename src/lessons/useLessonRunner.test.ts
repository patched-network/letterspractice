import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import type { LessonActor } from './lessonActor';
import { buildWordStep, useLessonRunner, type LessonStep } from './useLessonRunner';

type Id = 'c' | 'a' | 'p' | 'e';

const flush = () => new Promise((r) => setTimeout(r, 0));

/** A letter that is nothing but a box; `x` moves as its choreography says. */
function boxActor(box: { x: number }): LessonActor {
  return {
    say: async () => {},
    silence: async () => {},
    canSpeak: () => false,
    speakPulse: async () => {},
    applyEffect: async () => {},
    eyesVisible: () => false,
    startIdle: () => () => {},
    boundsIn: () => ({ left: box.x, right: box.x + 50, top: 0, bottom: 100 }),
    setActive: () => {},
  };
}

function setup() {
  const at = { c: { x: 0 }, a: { x: 55 }, p: { x: 110 }, e: { x: 400 } };
  let arrive = () => {};
  const steps: LessonStep<Id>[] = [
    {
      kind: 'dialogue',
      actorId: 'e',
      text: 'Now watch what happens...',
      onEnter: () =>
        new Promise<void>((resolve) => {
          arrive = () => {
            at.e.x = 165;
            resolve();
          };
        }),
    },
    buildWordStep<Id>('cape', ['c', 'a', 'p', 'e']),
    { kind: 'dialogue', actorId: 'e', text: 'Hear that?' },
  ];
  const runner = useLessonRunner<Id>({
    steps,
    actors: new Map((Object.keys(at) as Id[]).map((id) => [id, boxActor(at[id])])),
    accentHue: ref(0),
    emit: { lessonComplete: () => {}, practiceNow: () => {} },
  });
  runner.stageContainerRef.value = { clientHeight: 400 } as HTMLElement;
  return { runner, arrive: () => arrive() };
}

describe('useLessonRunner: the sound cue waits for walking letters', () => {
  it('a press during a dialogue walk measures the letters where they land', async () => {
    const { runner, arrive } = setup();
    void runner.start();
    await flush();
    runner.handleAdvance(); // e is still on its way
    await flush();
    expect(runner.currentStep.value?.kind).toBe('word');
    expect(runner.audioButtonReady.value).toBe(false);

    runner.recomputeAudioButton(true); // a resize meanwhile
    expect(runner.audioButtonReady.value).toBe(false);

    arrive();
    await flush();
    expect(runner.audioButtonReady.value).toBe(true);
    expect(runner.audioButtonStyle.value).toMatchObject({ left: '-14px', width: '243px' }); // 0…215, padded
  });

  it('with the letters already there, it measures straight away', async () => {
    const { runner, arrive } = setup();
    void runner.start();
    await flush();
    arrive();
    await flush();
    runner.handleAdvance();
    await flush();
    expect(runner.audioButtonStyle.value).toMatchObject({ left: '-14px', width: '243px' });
  });
});
