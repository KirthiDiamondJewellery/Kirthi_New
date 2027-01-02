import * as migration_20270102_044853_initial from './20270102_044853_initial';

export const migrations = [
  {
    up: migration_20270102_044853_initial.up,
    down: migration_20270102_044853_initial.down,
    name: '20270102_044853_initial'
  },
];
