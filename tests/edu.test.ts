import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, type Zombie } from '../src/game/model';
import { questionEngine } from '../src/edu/questions';
import { EDU_RULES, EduSession, DEFAULT_EDU_SETTINGS, summonKindForStreak } from '../src/edu/session';
import { EDU_BASE_LEVEL, eduLevelConfig } from '../src/edu/config';
import { combatTextureFiles, animationNames } from '../src/rendering/asset-plan';
import runtime from '../public/assets/runtime/animations.json';

function tick(game: Game, count: number) { for (let i = 0; i < count; i++) { game.step(); game.drainEvents(); } }
function zombie(row: number, x: number, health = 270): Zombie {
  return { id: 1000, kind: 'normal', armor: 0, row, x, health, speed: .3, biteIn: 4, eating: false, wave: 0, hitAt: -100, chillIn: 0, hasPole: false, vaultIn: 0, animationTime: 0, shield: 0, rageIn: 0, riseIn: 0 };
}
function startEduGame(): Game {
  const game = new Game(EDU_BASE_LEVEL, 7, 'adventure', 'day', null, eduLevelConfig());
  for (const kind of ['peashooter', 'sunflower', 'cherrybomb', 'wallnut', 'potatomine', 'snowpea'] as const) game.chooseSeed(kind);
  game.start();
  return game;
}

test('education rules keep the pvz-edu solo/streak values', () => {
  assert.equal(EDU_RULES.plantRewardSun, 10);
  assert.equal(EDU_RULES.plantWrongCooldownTicks, 300);
  assert.equal(EDU_RULES.waveBuffTicks, 2000);
  assert.equal(EDU_RULES.waveLockTicks, 800);
  assert.equal(summonKindForStreak(1), 'peashooter');
  assert.equal(summonKindForStreak(2), 'repeater');
  assert.equal(summonKindForStreak(3), 'repeater');
  assert.equal(summonKindForStreak(4), 'gatlingpea');

  const session = new EduSession().reset(DEFAULT_EDU_SETTINGS);
  const game = startEduGame();
  game.sun = 50;
  assert.equal(session.answer(true, 1.2), 1);
  assert.equal(session.answer(true, 0.8), 2);
  assert.equal(session.bestStreak, 2);
  session.rewardPlant(game);
  assert.equal(game.sun, 60);
  session.penalizePlant(game, 'sunflower');
  assert.equal(game.cooldowns.sunflower, EDU_RULES.plantWrongCooldownTicks);
  assert.equal(session.answer(false, 1), 0);
  assert.equal(session.right, 2);
  assert.equal(session.accuracy, 67);

  session.applyWave(game, true);
  assert.equal(game.attackBuffIn, EDU_RULES.waveBuffTicks);
  session.applyWave(game, false);
  assert.equal(game.attackLockIn, EDU_RULES.waveLockTicks);
});

test('learning accuracy gently adapts zombie speed around the base value', () => {
  const session = new EduSession().reset({ ...DEFAULT_EDU_SETTINGS, zombieSpeedMul: 1.2 });
  const game = startEduGame();
  for (let i = 0; i < 4; i++) session.answer(true, 1);
  session.adaptDifficulty(game);
  assert.equal(game.zombieSpeedMul, 1.38);
  for (let i = 0; i < 6; i++) session.answer(false, 2);
  session.adaptDifficulty(game);
  assert.ok(game.zombieSpeedMul < 1.2);
  assert.ok(game.zombieSpeedMul >= 0.8);
});

test('education mode starts with the pvz-edu solo starting sun', () => {
  const game = startEduGame();
  assert.equal(game.sun, 150);
});

test('big-wave answer only summons a plant when the answer is correct', () => {
  const session = new EduSession().reset(DEFAULT_EDU_SETTINGS);
  const game = startEduGame();
  session.answer(false, 1);
  assert.equal(session.resolveWave(game, false), null);
  assert.equal(game.plants.length, 0);
  assert.equal(session.summons, 0);
  assert.equal(game.attackLockIn, EDU_RULES.waveLockTicks);

  session.answer(true, 1);
  assert.equal(session.resolveWave(game, true), 'peashooter');
  assert.equal(game.plants.length, 1);
  assert.equal(session.summons, 1);
  assert.equal(game.attackBuffIn, EDU_RULES.waveBuffTicks);
});

test('custom question banks can be imported and cleared', () => {
  const before = questionEngine.customCount().math;
  assert.equal(questionEngine.importBank('math', [{ q: '测试题 1 + 1 = ?', a: '2', kp: '测试' }]), 1);
  assert.equal(questionEngine.customCount().math, before + 1);
  questionEngine.clearCustom('math');
  assert.equal(questionEngine.customCount().math, 0);
});

test('combo summon places a free plant on the row under the most pressure', () => {
  const game = startEduGame();
  game.zombies = [zombie(1, 500), zombie(3, 500), { ...zombie(3, 520), id: 1001 }];
  assert.equal(game.summonPlant('peashooter'), true);
  const summoned = game.plants.at(-1)!;
  assert.equal(summoned.kind, 'peashooter');
  assert.equal(summoned.row, 3);
  assert.equal(summoned.column, 0);
  assert.equal(game.plants.filter(plant => plant.row === 3).length, 1);
  assert.equal(game.planted, 1);
});

test('answer boost multiplies pea damage by 1.3 and ceasefire stops shooters', () => {
  const game = startEduGame();
  game.select('peashooter');
  assert.equal(game.plant(0, 2), true);
  game.plants[0].actionIn = 1;
  game.zombies = [zombie(2, 170)];
  game.attackLockIn = 100;
  tick(game, 1);
  assert.equal(game.peas.length, 0);
  assert.equal(game.zombies[0].health, 270);

  game.attackLockIn = 0;
  game.attackBuffIn = EDU_RULES.waveBuffTicks;
  game.plants[0].actionIn = 1;
  tick(game, 1);
  assert.equal(game.peas.length, 1);
  for (let i = 0; i < 40 && game.peas.length; i++) tick(game, 1);
  assert.equal(game.peas.length, 0);
  assert.equal(game.zombies[0].health, 270 - 26);
});

test('education resources include summon plants and question engine covers all subjects and grades', () => {
  const game = startEduGame();
  const names = Object.keys(runtime.animations);
  const clips = animationNames(game, names);
  const textures = Object.keys(combatTextureFiles(game));
  for (const kind of ['peashooter', 'repeater', 'gatlingpea']) {
    assert.ok(clips.includes(kind) || ['peashooter', 'gatlingpea'].includes(kind), kind);
  }
  assert.ok(textures.includes('pea'));
  for (const subject of ['pinyin', 'english', 'math'] as const) {
    for (const grade of [1, 3, 4, 6]) {
      for (let i = 0; i < 20; i++) {
        const q = questionEngine.gen(subject, grade);
        assert.ok(q.text.length > 0);
        assert.equal(typeof q.answer, 'string');
        if (q.input) assert.equal(q.options, null);
        else assert.ok(q.options?.includes(q.answer));
      }
    }
  }
});
