import * as migration_20270102_044853_initial from './20270102_044853_initial';
import * as migration_20270102_140422_throwaway from './20270102_140422_throwaway';

export const migrations = [
  {
    up: migration_20270102_044853_initial.up,
    down: migration_20270102_044853_initial.down,
    name: '20270102_044853_initial',
  },
  {
    up: migration_20270102_140422_throwaway.up,
    down: migration_20270102_140422_throwaway.down,
    name: '20270102_140422_throwaway'
  },
];
