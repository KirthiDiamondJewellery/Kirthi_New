import * as migration_20261225_183531_initial from './20261225_183531_initial';

export const migrations = [
  {
    up: migration_20261225_183531_initial.up,
    down: migration_20261225_183531_initial.down,
    name: '20261225_183531_initial'
  },
];
