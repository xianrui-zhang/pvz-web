/* Type declarations for the edu-bank package (plain ESM JS, no bundled types).
 * These mirror the Question/StatRecord contract — keep in sync with edu-bank/src. */

declare module 'edu-bank' {
  export type EduSubject = 'pinyin' | 'english' | 'math' | 'chinese';
  export type AnswerMode = 'choice' | 'input';
  export type EduVolume = '' | 'up' | 'down';

  export interface Question {
    text: string;
    sub: string;
    options: string[] | null;
    answer: string;
    tip: string;
    kp: string;
    input: boolean;
    passage?: string;
    volume?: string;
  }

  export interface StatRecord {
    kp: string;
    subject: string;
    grade: number;
    correct: boolean;
    t: number;
    time: number;
    mode: string;
    text: string;
    sub?: string;
    options?: string[] | null;
    answer?: string;
    tip?: string;
    input?: boolean;
  }

  export interface StatCalc { total: number; right: number; acc: number; avgT: number }
  export interface KpStat extends StatCalc { kp: string }
  export interface GradeStat extends StatCalc { grade: number }
  export interface DayStat { key: string; label: string; total: number; acc: number }
  export interface StatsReport extends StatCalc {
    today: StatCalc;
    days: DayStat[];
    bySubject: Record<EduSubject, StatCalc>;
    byMode: { solo: StatCalc; battle: StatCalc };
    grades: GradeStat[];
    kps: KpStat[];
    weak: KpStat[];
    streakDays: number;
    recent: StatRecord[];
    storage: 'IndexedDB' | 'localStorage';
  }

  export class QuestionEngine {
    config: { subject: EduSubject; grade: number; volume: string; answerMode: AnswerMode; battleSpeed: boolean };
    custom: {
      pinyinChars: { h: string; p: string }[];
      englishWords: { en: string; zh: string; grade: number; volume?: string }[];
      mathQuestions: { q: string; a: string; kp?: string; volume?: string }[];
      chineseQuestions: { q: string; a: string; kp?: string; options?: string[]; passage?: string; volume?: string }[];
    };
    ready: Promise<void>;
    constructor();
    gen(subject?: EduSubject, grade?: number, kp?: string, volume?: string): Question;
    genPair(subject?: EduSubject, grade?: number, volume?: string): [Question, Question];
    toChoice(q: Question): Question;
    importBank(subject: EduSubject, data: unknown): number;
    clearCustom(subject: EduSubject): void;
    customCount(): Record<EduSubject, number>;
    saveCustom(): void;
  }

  export class StatStore {
    KEY: string;
    MASTERED_KEY: string;
    init(): Promise<this>;
    whenReady(): Promise<this>;
    record(q: Question, correct: boolean, seconds: number, mode?: string): void;
    wrongQuestions(limit?: number): Question[];
    masterWrong(text: string): void;
    all(): StatRecord[];
    report(): StatsReport;
    clear(): Promise<void>;
  }

  export class LocalStore {
    DB_NAME: string;
    ready: Promise<LocalStore>;
    usingIDB(): boolean;
    loadStats(): Promise<StatRecord[]>;
    addStat(rec: StatRecord): Promise<void>;
    clearStats(): Promise<void>;
    getKV(key: string): Promise<unknown>;
    setKV(key: string, value: unknown): Promise<void>;
    removeKV(key: string): Promise<void>;
  }

  export const questionEngine: QuestionEngine;
  export const statStore: StatStore;
  export const localDB: LocalStore;
  export const BANKS: Record<string, any>;
  export const BANK_TEMPLATE: Record<string, { desc: string; example: unknown[] }>;
}
