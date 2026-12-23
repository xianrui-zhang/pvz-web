import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, type Zombie } from '../src/game/model';
import { questionEngine, statStore } from '../src/edu/questions';
import { EDU_RULES, EduSession, DEFAULT_EDU_SETTINGS } from '../src/edu/session';
import { EDU_BASE_LEVEL, eduLevelConfig } from '../src/edu/config';
import { PlayerProfile } from '../src/platform/profile';
import { EDU_UNLOCK, resolveEduUnlock } from '../src/edu/progress';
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

test('education rules keep pvz-edu solo values without extra rewards', () => {
  assert.equal(EDU_RULES.plantWrongCooldownTicks, 300);
  assert.equal(EDU_RULES.waveBuffTicks, 2000);
  assert.equal(EDU_RULES.waveLockTicks, 800);
  assert.equal(EDU_RULES.buffMultiplier, 1.3);

  const session = new EduSession().reset(DEFAULT_EDU_SETTINGS);
  const game = startEduGame();
  game.sun = 50;
  assert.equal(session.answer(true, 1.2), 1);
  assert.equal(session.answer(true, 0.8), 2);
  assert.equal(session.bestStreak, 2);
  assert.equal(game.sun, 50);
  assert.equal(game.plants.length, 0);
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

test('big-wave answers apply buff or ceasefire without summoning free plants', () => {
  const session = new EduSession().reset(DEFAULT_EDU_SETTINGS);
  const game = startEduGame();
  const before = game.plants.length;
  session.answer(false, 1);
  session.resolveWave(game, false);
  assert.equal(game.plants.length, before);
  assert.equal(game.attackLockIn, EDU_RULES.waveLockTicks);

  session.answer(true, 1);
  session.resolveWave(game, true);
  assert.equal(game.plants.length, before);
  assert.equal(game.attackBuffIn, EDU_RULES.waveBuffTicks);
  assert.equal(session.report().bestStreak, 1);
});

test('custom question banks can be imported and cleared', () => {
  const before = questionEngine.customCount().math;
  assert.equal(questionEngine.importBank('math', [{ q: '测试题 1 + 1 = ?', a: '2', kp: '测试' }]), 1);
  assert.equal(questionEngine.customCount().math, before + 1);
  questionEngine.clearCustom('math');
  assert.equal(questionEngine.customCount().math, 0);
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

test('question engine covers all subjects and grades with normal plant resources', () => {
  const game = startEduGame();
  const clips = animationNames(game, Object.keys(runtime.animations));
  const textures = Object.keys(combatTextureFiles(game));
  assert.ok(clips.includes('peashooter'));
  assert.ok(textures.includes('pea'));
  for (const subject of ['pinyin', 'english', 'math', 'chinese'] as const) {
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

test('chinese grade-4 bank covers A-type questions with valid four choices', () => {
  const subs = new Set<string>();
  for (let i = 0; i < 1500; i++) {
    const q = questionEngine.gen('chinese', 4);
    subs.add(q.sub);
    assert.ok(q.text.length > 0);
    assert.equal(q.input, false);
    assert.equal(q.options?.length, 4);
    assert.ok(q.options!.includes(q.answer));
    assert.equal(new Set(q.options).size, 4);
    if (q.sub === '阅读理解') assert.ok(q.passage && q.passage.length > 50);
    else assert.equal(q.passage, undefined);
  }
  for (const expected of ['古诗补句', '古诗作者', '古诗出处', '古诗朝代', '多音字辨析', '选字填空', '近义词', '反义词', '成语补充', '修辞判断', '关联词搭配', '病句修改', '字词释义', '词语搭配', '日积月累', '文学常识', '看拼音写词语', '句子改写', '阅读理解']) {
    assert.ok(subs.has(expected), `missing question type: ${expected}`);
  }
  for (const pair of questionEngine.genPair('chinese', 4)) {
    assert.equal(pair.passage, undefined);
  }
});

test('adventure mode unlocks at 30 correct answers, 80% accuracy and one completed session', () => {
  assert.equal(EDU_UNLOCK.correctAnswers, 30);
  assert.equal(EDU_UNLOCK.accuracyPercent, 80);
  assert.equal(EDU_UNLOCK.completedGames, 1);

  const exact = resolveEduUnlock({ total: 50, right: 40 }, 1, false);
  assert.equal(exact.accuracy, 80);
  assert.equal(exact.unlocked, true);

  const lowAccuracy = resolveEduUnlock({ total: 40, right: 31 }, 1, false);
  assert.equal(lowAccuracy.accuracyMet, false);
  assert.equal(lowAccuracy.unlocked, false);

  const fewAnswers = resolveEduUnlock({ total: 30, right: 29 }, 1, false);
  assert.equal(fewAnswers.correctMet, false);
  assert.equal(fewAnswers.unlocked, false);

  const noFinishedGame = resolveEduUnlock({ total: 40, right: 36 }, 0, false);
  assert.equal(noFinishedGame.finishedMet, false);
  assert.equal(noFinishedGame.unlocked, false);

  const teacher = resolveEduUnlock({ total: 0, right: 0 }, 0, true);
  assert.equal(teacher.unlocked, true);

  const permanent = resolveEduUnlock({ total: 10, right: 5 }, 0, false, true);
  assert.equal(permanent.unlocked, true);
});

test('education config can include purchased upgrade plants', () => {
  const config = eduLevelConfig(['gatlingpea', 'twinsunflower']);
  assert.ok(config.seeds.includes('gatlingpea'));
  assert.ok(config.seeds.includes('twinsunflower'));
  assert.equal(config.initialSun, 150);
});

test('education zombies drop shop coins only when coin drops are enabled', () => {
  const disabled = new Game(EDU_BASE_LEVEL, 7, 'adventure', 'day', null, eduLevelConfig());
  disabled.startDuel(5);
  for (let i = 0; i < 80; i++) disabled.summonDuelZombie('normal');
  for (const zombie of disabled.zombies) zombie.health = 0;
  tick(disabled, 1);
  assert.equal(disabled.coins.length, 0);

  const enabled = new Game(EDU_BASE_LEVEL, 7, 'adventure', 'day', null, eduLevelConfig());
  enabled.coinDrops = true;
  enabled.startDuel(5);
  for (let i = 0; i < 300; i++) enabled.summonDuelZombie('normal');
  for (const zombie of enabled.zombies) zombie.health = 0;
  tick(enabled, 1);
  assert.ok(enabled.coins.length > 0);
  assert.ok(enabled.coins.every(coin => coin.value === 10 || coin.value === 50));
});

test('education shop purchases can ignore adventure level gates', () => {
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
  const profile = new PlayerProfile(storage);
  profile.data.money = 500;
  assert.equal(profile.buy('rake'), false);
  assert.equal(profile.buy('rake', false, true), true);
  assert.equal(profile.data.money, 300);
  assert.equal(profile.data.purchases.rake, 3);
});

test('wrong book records full questions, dedupes and clears mastered ones', async () => {
  await statStore.clear();
  const q = questionEngine.toChoice(questionEngine.gen('math', 4));
  statStore.record(q, false, 2.5, 'solo');
  statStore.record(q, false, 1.5, 'solo');
  const wrong = statStore.wrongQuestions();
  assert.equal(wrong.length, 1);
  assert.equal(wrong[0].text, q.text.slice(0, 60));
  assert.equal(wrong[0].answer, q.answer);
  assert.deepEqual(wrong[0].options, q.options);
  assert.equal(wrong[0].kp, q.kp);

  statStore.masterWrong(q.text);
  assert.equal(statStore.wrongQuestions().length, 0);
  statStore.record(q, true, 1, 'drill');
  assert.equal(statStore.wrongQuestions().length, 0);
  await statStore.clear();
});

test('question engine can target a specific knowledge point', () => {
  for (const kp of ['拼音标注', '英译中', '运算律·乘法分配律', '线与角·角度计算']) {
    const subject = kp.startsWith('拼音') ? 'pinyin' : kp.startsWith('英') ? 'english' : 'math';
    const q = questionEngine.gen(subject as 'pinyin' | 'english' | 'math', 4, kp);
    assert.equal(q.kp, kp);
  }
});
