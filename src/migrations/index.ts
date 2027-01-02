import * as migration_20270102_044853_initial from './20270102_044853_initial';
import * as migration_20270102_133317_throwaway from './20270102_133317_throwaway';

export const migrations = [
  {
    up: migration_20270102_044853_initial.up,
    down: migration_20270102_044853_initial.down,
    name: '20270102_044853_initial',
  },
  {
    up: migration_20270102_133317_throwaway.up,
    down: migration_20270102_133317_throwaway.down,
    name: '20270102_133317_throwaway'
  },
];
