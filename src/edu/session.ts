/* Education-mode rules session (ported from the solo rules in pvz-edu/js/game.js).
 * - Planting requires a correct answer: +10 sun reward; wrong answer cools the card 3 s.
 * - Big wave question: correct -> 20 s attack boost (x1.3); wrong -> 8 s ceasefire.
 * - Correct-answer combo summons free plants: 1 -> peashooter, 2+ -> repeater, 4+ -> gatlingpea.
 * - Learning performance gently adapts zombie speed around the configured base value. */

import { isUpgrade, type PlantKind } from '../game/config';
import type { Game } from '../game/model';
import type { AnswerMode, EduSubject } from './questions';

export interface EduSettings {
  subject: EduSubject;
  grade: number;
  answerMode: AnswerMode;
  zombieSpeedMul: number;
  plantPowerMul: number;
}

export const DEFAULT_EDU_SETTINGS: EduSettings = {
  subject: 'pinyin', grade: 4, answerMode: 'choice', zombieSpeedMul: 1, plantPowerMul: 1,
};

export const EDU_RULES = {
  plantRewardSun: 10,
  plantWrongCooldownTicks: 300, // 3 s at TICK_MS = 10
  waveBuffTicks: 2000, // 20 s
  waveLockTicks: 800, // 8 s
  buffMultiplier: 1.3,
  summon: { base: 'peashooter', streak2: 'repeater', streak4: 'gatlingpea' },
} as const;

export function summonKindForStreak(streak: number): PlantKind {
  if (streak >= 4) return EDU_RULES.summon.streak4;
  if (streak >= 2) return EDU_RULES.summon.streak2;
  return EDU_RULES.summon.base;
}

export interface EduRunReport {
  subject: EduSubject;
  grade: number;
  total: number;
  right: number;
  acc: number;
  avgT: number;
  bestStreak: number;
  summons: number;
}

export class EduSession {
  settings: EduSettings = { ...DEFAULT_EDU_SETTINGS };
  streak = 0;
  bestStreak = 0;
  total = 0;
  right = 0;
  timeSum = 0;
  summons = 0;

  get accuracy(): number { return this.total ? Math.round(this.right / this.total * 100) : 0; }
  get averageTime(): number { return this.right ? Math.round(this.timeSum / this.right * 10) / 10 : 0; }

  reset(settings: EduSettings): this {
    this.settings = { ...settings };
    this.streak = 0; this.bestStreak = 0; this.total = 0; this.right = 0; this.timeSum = 0; this.summons = 0;
    return this;
  }

  answer(ok: boolean, seconds: number): number {
    this.total++;
    if (ok) {
      this.right++;
      this.timeSum += seconds;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
    } else this.streak = 0;
    return this.streak;
  }

  /** Apply the configured base difficulty multipliers once when the level starts. */
  applyBaseModifiers(game: Game): void {
    game.plantPowerMul = this.settings.plantPowerMul;
    game.zombieSpeedMul = this.settings.zombieSpeedMul;
  }

  /** Correct planting answer rewards bonus sun (matches pvz-edu +10). */
  rewardPlant(game: Game): void {
    game.sun += EDU_RULES.plantRewardSun;
  }

  /** Wrong planting answer puts the card on a short cooldown (matches pvz-edu 3 s). */
  penalizePlant(game: Game, kind: PlantKind): void {
    if (kind === 'wintermelon') {
      game.wintermelonCooldown = Math.max(game.wintermelonCooldown, EDU_RULES.plantWrongCooldownTicks);
      return;
    }
    if (isUpgrade(kind)) {
      game.upgradeCooldowns[kind] = Math.max(game.upgradeCooldowns[kind], EDU_RULES.plantWrongCooldownTicks);
      return;
    }
    game.cooldowns[kind] = Math.max(game.cooldowns[kind], EDU_RULES.plantWrongCooldownTicks);
  }

  /** Big-wave question outcome: correct grants an attack boost, wrong triggers a ceasefire. */
  applyWave(game: Game, ok: boolean): void {
    if (ok) game.attackBuffIn = EDU_RULES.waveBuffTicks;
    else game.attackLockIn = EDU_RULES.waveLockTicks;
  }

  /** Resolve a big-wave answer: only a correct answer rewards a combo summon. */
  resolveWave(game: Game, ok: boolean): PlantKind | null {
    this.applyWave(game, ok);
    this.adaptDifficulty(game);
    return ok ? this.summon(game) : null;
  }

  /** Combo reward: summon a free plant on the row under the most pressure. */
  summon(game: Game): PlantKind | null {
    const kind = summonKindForStreak(this.streak);
    if (!game.summonPlant(kind)) return null;
    this.summons++;
    return kind;
  }

  /** Learning performance adjusts zombie speed by at most +/-15% around the base setting. */
  adaptDifficulty(game: Game): void {
    const factor = this.total < 4 ? 1 : this.accuracy >= 80 ? 1.15 : this.accuracy < 50 ? 0.85 : 1;
    game.zombieSpeedMul = Math.round(this.settings.zombieSpeedMul * factor * 100) / 100;
  }

  report(): EduRunReport {
    return {
      subject: this.settings.subject,
      grade: this.settings.grade,
      total: this.total,
      right: this.right,
      acc: this.accuracy,
      avgT: this.averageTime,
      bestStreak: this.bestStreak,
      summons: this.summons,
    };
  }
}
