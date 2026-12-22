import { LEVELS, type LevelConfig, type LevelId, type PlantKind } from '../game/config';

/** Education mode runs on the daytime five-lane lawn (level 1–9 rules) with a dedicated config. */
export const EDU_BASE_LEVEL: LevelId = 9;

export function eduLevelConfig(upgrades: readonly PlantKind[] = []): LevelConfig {
  const base = LEVELS[EDU_BASE_LEVEL];
  const seeds = [...base.seeds, ...upgrades.filter(kind => !base.seeds.includes(kind))];
  return {
    ...base,
    label: '教育',
    title: '答题守护草坪',
    description: '答题才能种下植物，大波来袭时答对强化攻击，守住五条草坪！',
    seeds,
    initialSun: 150,
  };
}
