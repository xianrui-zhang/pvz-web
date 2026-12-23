/* Shim: the question engine / statistics now live in the edu-bank package.
 * Re-exported here so existing imports ('./questions') keep working unchanged. */

export {
  QuestionEngine,
  StatStore,
  questionEngine,
  statStore,
} from 'edu-bank';
export type {
  EduSubject,
  EduVolume,
  AnswerMode,
  Question,
  StatRecord,
  StatCalc,
  KpStat,
  GradeStat,
  DayStat,
  StatsReport,
} from 'edu-bank';
