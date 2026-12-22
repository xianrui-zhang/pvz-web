/* Two-player education duel: both players answer on the same field.
 * Player 1 (plants) and Player 2 (zombies) race the same round of questions;
 * a correct answer summons a unit and the first correct answer per round wins
 * a 10 s battlefield buff while locking the opponent for 3 s. */

import type { Game } from '../game/model';
import type { PlantKind, ZombieKind } from '../game/config';
import { questionEngine, type Question } from './questions';
import { statStore } from './questions';

export const BATTLE_RULES = {
  durationTicks: 18_000, // 180 s at 10 ms per tick
  firstRoundTicks: 400, // 4 s
  roundIntervalTicks: 700, // 7 s
  roundWaitTicks: 100, // 1 s retry when a player is still busy
  questionTimeoutTicks: 2_000, // 20 s
  wrongLockTicks: 500, // 5 s
  raceBuffTicks: 1_000, // 10 s
  raceOpponentLockTicks: 300, // 3 s
  baseHp: 5,
  buffMultiplier: 1.3,
  scorePerCorrect: 10,
} as const;

export interface BattleSettings {
  subject: 'pinyin' | 'english' | 'math';
  grade: number;
  zombieSpeedMul: number;
  plantPowerMul: number;
}

export type BattlePlayerId = 'p1' | 'p2';

export interface BattlePlayer {
  id: BattlePlayerId;
  score: number;
  correct: number;
  total: number;
  timeSum: number;
  streak: number;
  summons: number;
  question: Question | null;
  questionStart: number;
  lockUntil: number;
  buffUntil: number;
  message: string;
  messageKind: '' | 'ok' | 'no' | 'info';
}

export interface BattlePlayerReport {
  score: number;
  correct: number;
  total: number;
  acc: number;
  avgT: number;
  summons: number;
}

export interface BattleResult {
  winner: BattlePlayerId;
  subject: BattleSettings['subject'];
  grade: number;
  baseHp: number;
  duration: number;
  p1: BattlePlayerReport;
  p2: BattlePlayerReport;
}

const PLANT_NAMES: Record<string, string> = {
  peashooter: '豌豆射手',
  repeater: '双发射手',
  gatlingpea: '机枪射手',
};
const ZOMBIE_NAMES: Record<string, string> = {
  normal: '普通僵尸',
  cone: '路障僵尸',
  bucket: '铁桶僵尸',
};

function createPlayer(id: BattlePlayerId): BattlePlayer {
  return {
    id, score: 0, correct: 0, total: 0, timeSum: 0, streak: 0, summons: 0,
    question: null, questionStart: 0, lockUntil: 0, buffUntil: 0,
    message: '', messageKind: '',
  };
}

export class EduBattle {
  settings: BattleSettings;
  players: Record<BattlePlayerId, BattlePlayer> = { p1: createPlayer('p1'), p2: createPlayer('p2') };
  version = 0;
  finished = false;
  winner: BattlePlayerId | null = null;
  baseHp: number = BATTLE_RULES.baseHp;
  elapsedTicks = 0;

  private startTick = 0;
  private nextRoundTick: number = BATTLE_RULES.firstRoundTicks;
  private roundWinner: BattlePlayerId | null = null;
  private totalTicks: number = BATTLE_RULES.durationTicks;

  constructor(settings: BattleSettings) {
    this.settings = { ...settings };
  }

  start(game: Game) {
    this.players = { p1: createPlayer('p1'), p2: createPlayer('p2') };
    this.version = 0;
    this.finished = false;
    this.winner = null;
    this.baseHp = game.duelBaseHp;
    this.startTick = game.ticks;
    this.elapsedTicks = 0;
    this.nextRoundTick = game.ticks + BATTLE_RULES.firstRoundTicks;
    this.roundWinner = null;
    this.applyModifiers(game, game.ticks);
  }

  player(id: BattlePlayerId): BattlePlayer {
    return this.players[id];
  }

  accuracy(player: BattlePlayer): number {
    return player.total ? Math.round(player.correct / player.total * 100) : 0;
  }

  averageTime(player: BattlePlayer): number {
    return player.correct ? Math.round(player.timeSum / player.correct * 10) / 10 : 0;
  }

  remainingSeconds(): number {
    return Math.max(0, Math.ceil((this.totalTicks - this.elapsedTicks) / 100));
  }

  buffActive(id: BattlePlayerId, now: number): boolean {
    return now < this.players[id].buffUntil;
  }

  update(game: Game): boolean {
    if (this.finished || game.phase === 'paused' || game.phase === 'won') return false;
    const before = this.version;
    const now = game.ticks;
    this.elapsedTicks = Math.max(0, now - this.startTick);
    this.baseHp = game.duelBaseHp;

    if (game.duelBaseHp <= 0 || game.phase === 'lost') {
      this.finish('p2', game);
      return true;
    }
    if (this.elapsedTicks >= this.totalTicks) {
      this.finish(game.duelBaseHp > 0 ? 'p1' : 'p2', game);
      return true;
    }

    for (const id of ['p1', 'p2'] as const) {
      const p = this.players[id];
      if (p.question && now - p.questionStart >= BATTLE_RULES.questionTimeoutTicks) {
        p.question = null;
        p.message = '超时换题…';
        p.messageKind = 'info';
        this.nextRoundTick = Math.min(this.nextRoundTick, now + BATTLE_RULES.roundWaitTicks);
        this.version++;
      }
    }

    if (now >= this.nextRoundTick) {
      const free = (['p1', 'p2'] as const).every(id => !this.players[id].question && now >= this.players[id].lockUntil);
      if (free) this.issueRound(now);
      else this.nextRoundTick = now + BATTLE_RULES.roundWaitTicks;
    }

    this.applyModifiers(game, now);
    return this.version !== before;
  }

  answer(id: BattlePlayerId, option: string, game: Game): 'ignored' | 'correct' | 'wrong' {
    if (this.finished || game.phase !== 'playing') return 'ignored';
    const p = this.players[id];
    const now = game.ticks;
    const question = p.question;
    if (!question || now < p.lockUntil || now < p.questionStart) return 'ignored';

    const ok = option.trim() === question.answer;
    const seconds = Math.max(0, (now - p.questionStart) / 100);
    p.total++;
    p.question = null;
    p.questionStart = 0;
    statStore.record(question, ok, seconds, 'battle');

    if (ok) {
      p.correct++;
      p.timeSum += seconds;
      p.score += BATTLE_RULES.scorePerCorrect;
      p.streak++;
      if (!this.roundWinner) this.raceWin(id, now);
      const unit = this.summon(id, game);
      p.message = `回答正确！召唤${unit ?? '单位'}`;
      if (this.buffActive(id, now)) p.message += ' · 战场优势生效中';
      p.messageKind = 'ok';
    } else {
      p.streak = 0;
      p.lockUntil = now + BATTLE_RULES.wrongLockTicks;
      p.message = `答错了，正确答案：${question.answer}（锁定 5 秒）`;
      p.messageKind = 'no';
    }
    this.applyModifiers(game, now);
    this.version++;
    return ok ? 'correct' : 'wrong';
  }

  report(): BattleResult {
    const summarize = (p: BattlePlayer): BattlePlayerReport => ({
      score: p.score,
      correct: p.correct,
      total: p.total,
      acc: this.accuracy(p),
      avgT: this.averageTime(p),
      summons: p.summons,
    });
    return {
      winner: this.winner ?? (this.baseHp > 0 ? 'p1' : 'p2'),
      subject: this.settings.subject,
      grade: this.settings.grade,
      baseHp: this.baseHp,
      duration: Math.round(this.elapsedTicks / 100),
      p1: summarize(this.players.p1),
      p2: summarize(this.players.p2),
    };
  }

  private issueRound(now: number) {
    this.roundWinner = null;
    const pair = questionEngine.genPair(this.settings.subject, this.settings.grade);
    const ids: BattlePlayerId[] = ['p1', 'p2'];
    ids.forEach((id, index) => {
      const p = this.players[id];
      p.question = pair[index];
      p.questionStart = now;
      p.message = '';
      p.messageKind = '';
    });
    this.nextRoundTick = now + BATTLE_RULES.roundIntervalTicks;
    this.version++;
  }

  private raceWin(id: BattlePlayerId, now: number) {
    this.roundWinner = id;
    const winner = this.players[id];
    const opponent = this.players[id === 'p1' ? 'p2' : 'p1'];
    winner.buffUntil = now + BATTLE_RULES.raceBuffTicks;
    opponent.lockUntil = Math.max(opponent.lockUntil, now + BATTLE_RULES.raceOpponentLockTicks);
    if (opponent.question) {
      opponent.question = null;
      opponent.questionStart = 0;
    }
    opponent.message = '对方抢先答对，你被锁定 3 秒！';
    opponent.messageKind = 'no';
  }

  private summon(id: BattlePlayerId, game: Game): string | null {
    const p = this.players[id];
    if (id === 'p1') {
      const kind: PlantKind = p.streak >= 4 ? 'gatlingpea' : p.streak >= 2 ? 'repeater' : 'peashooter';
      if (!game.summonDuelPlant(kind)) return null;
      p.summons++;
      return PLANT_NAMES[kind];
    }
    const kind: ZombieKind = p.streak >= 5 ? 'bucket' : p.streak >= 3 ? 'cone' : 'normal';
    if (!game.summonDuelZombie(kind)) return null;
    p.summons++;
    return ZOMBIE_NAMES[kind];
  }

  private finish(winner: BattlePlayerId, game: Game) {
    if (this.finished) return;
    this.finished = true;
    this.winner = winner;
    this.baseHp = game.duelBaseHp;
    game.endDuel(winner === 'p1');
    this.version++;
  }

  private applyModifiers(game: Game, now: number) {
    const plantBuff = this.buffActive('p1', now) ? BATTLE_RULES.buffMultiplier : 1;
    const zombieBuff = this.buffActive('p2', now) ? BATTLE_RULES.buffMultiplier : 1;
    game.plantPowerMul = Math.round(this.settings.plantPowerMul * plantBuff * 100) / 100;
    game.zombieSpeedMul = Math.round(this.settings.zombieSpeedMul * zombieBuff * 100) / 100;
  }
}
