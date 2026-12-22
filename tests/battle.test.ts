import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/model';
import { eduLevelConfig, EDU_BASE_LEVEL } from '../src/edu/config';
import { BATTLE_RULES, EduBattle } from '../src/edu/battle';

function tick(game: Game, count: number) { for (let i = 0; i < count; i++) { game.step(); game.drainEvents(); } }
function startDuel() {
  const game = new Game(EDU_BASE_LEVEL, 7, 'adventure', 'day', null, eduLevelConfig());
  game.startDuel(BATTLE_RULES.baseHp);
  const battle = new EduBattle({ subject: 'math', grade: 1, zombieSpeedMul: 1, plantPowerMul: 1 });
  battle.start(game);
  return { game, battle };
}

test('duel mode starts with base HP, no sun, waves or mowers and can summon units', () => {
  const { game } = startDuel();
  assert.equal(game.duel, true);
  assert.equal(game.duelBaseHp, 5);
  assert.equal(game.phase, 'playing');
  assert.equal(game.sun, 0);
  assert.equal(game.mowers.length, 0);
  assert.deepEqual(game.seeds, ['peashooter', 'repeater', 'gatlingpea']);

  assert.equal(game.summonDuelPlant('peashooter'), true);
  assert.equal(game.plants.length, 1);
  assert.equal(game.plants[0].kind, 'peashooter');
  assert.equal(game.summonDuelZombie('cone'), true);
  assert.equal(game.zombies.length, 1);
  assert.equal(game.zombies[0].kind, 'cone');
});

test('duel rounds reward the first correct answer, summon by type and lock wrong answers', () => {
  const { game, battle } = startDuel();
  tick(game, BATTLE_RULES.firstRoundTicks);
  assert.equal(battle.update(game), true);

  const q1 = battle.player('p1').question!;
  assert.ok(q1 && q1.options?.includes(q1.answer));
  assert.equal(battle.answer('p1', q1.answer, game), 'correct');
  assert.equal(battle.player('p1').score, 10);
  assert.equal(battle.player('p1').summons, 1);
  assert.equal(battle.player('p2').question, null);
  assert.ok(battle.player('p2').lockUntil > game.ticks);
  assert.ok(battle.buffActive('p1', game.ticks));
  assert.equal(game.plants.at(-1)?.kind, 'peashooter');
  assert.equal(game.plantPowerMul, BATTLE_RULES.buffMultiplier);

  tick(game, BATTLE_RULES.roundIntervalTicks);
  assert.equal(battle.update(game), true);
  const q2 = battle.player('p2').question!;
  assert.equal(battle.answer('p2', q2.answer, game), 'correct');
  assert.equal(battle.player('p2').summons, 1);
  assert.ok(game.zombies.length >= 1);
  assert.equal(game.zombieSpeedMul, BATTLE_RULES.buffMultiplier);

  tick(game, BATTLE_RULES.roundIntervalTicks);
  battle.update(game);
  const q3 = battle.player('p1').question!;
  const before = game.ticks;
  assert.equal(battle.answer('p1', '__wrong__', game), 'wrong');
  assert.equal(battle.player('p1').question, null);
  assert.equal(battle.player('p1').streak, 0);
  assert.equal(battle.player('p1').lockUntil, before + BATTLE_RULES.wrongLockTicks);
  assert.ok(battle.player('p1').message.includes(q3.answer));
});

test('duel ends when zombies breach the base and reports both players', () => {
  const { game, battle } = startDuel();
  for (let i = 0; i < BATTLE_RULES.baseHp; i++) {
    game.summonDuelZombie('normal');
    game.zombies.at(-1)!.x = 0;
    tick(game, 1);
  }
  assert.equal(game.duelBaseHp, 0);
  assert.equal(game.phase, 'lost');
  assert.equal(battle.update(game), true);
  assert.equal(battle.finished, true);
  const rep = battle.report();
  assert.equal(rep.winner, 'p2');
  assert.equal(rep.baseHp, 0);
  assert.equal(rep.p1.total, 0);
  assert.equal(rep.p2.total, 0);
});
