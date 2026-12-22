/* Education progression: permanently unlock the adventure mode after learning goals. */

export const EDU_UNLOCK = {
  correctAnswers: 30,
  accuracyPercent: 80,
  completedGames: 1,
} as const;

export interface EduUnlockStats {
  total: number;
  right: number;
}

export interface EduUnlockState {
  total: number;
  right: number;
  accuracy: number;
  completedGames: number;
  correctMet: boolean;
  accuracyMet: boolean;
  finishedMet: boolean;
  teacherMode: boolean;
  permanentlyUnlocked: boolean;
  unlocked: boolean;
  qualifies: boolean;
}

export function resolveEduUnlock(
  stats: EduUnlockStats,
  completedGames: number,
  teacherMode: boolean,
  permanentlyUnlocked = false,
): EduUnlockState {
  const total = Math.max(0, Math.floor(stats.total || 0));
  const right = Math.min(total, Math.max(0, Math.floor(stats.right || 0)));
  const games = Math.max(0, Math.floor(completedGames || 0));
  const accuracy = total ? Math.round(right / total * 1000) / 10 : 0;
  const correctMet = right >= EDU_UNLOCK.correctAnswers;
  const accuracyMet = total > 0 && right * 100 >= total * EDU_UNLOCK.accuracyPercent;
  const finishedMet = games >= EDU_UNLOCK.completedGames;
  const qualifies = correctMet && accuracyMet && finishedMet;
  return {
    total,
    right,
    accuracy,
    completedGames: games,
    correctMet,
    accuracyMet,
    finishedMet,
    teacherMode,
    permanentlyUnlocked,
    unlocked: teacherMode || permanentlyUnlocked || qualifies,
    qualifies,
  };
}

const memory = new Map<string, string>();
const KEYS = {
  completedGames: 'pvz-edu-completed-games',
  teacherMode: 'pvz-edu-teacher-mode',
  adventureUnlocked: 'pvz-edu-adventure-unlocked',
} as const;

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return memory.get(key) ?? null; }
}
function write(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { memory.set(key, value); }
}

export function loadEduGamesCompleted(): number {
  return Math.max(0, Math.floor(Number(read(KEYS.completedGames)) || 0));
}
export function markEduGameCompleted(): number {
  const next = loadEduGamesCompleted() + 1;
  write(KEYS.completedGames, String(next));
  return next;
}
export function loadTeacherMode(): boolean {
  return read(KEYS.teacherMode) === '1';
}
export function saveTeacherMode(enabled: boolean): void {
  write(KEYS.teacherMode, enabled ? '1' : '0');
}
export function loadAdventureUnlocked(): boolean {
  return read(KEYS.adventureUnlocked) === '1';
}
export function saveAdventureUnlocked(): void {
  write(KEYS.adventureUnlocked, '1');
}
