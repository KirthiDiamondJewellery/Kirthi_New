import * as migration_20270102_114049_initial from './20270102_114049_initial';

export const migrations = [
  {
    up: migration_20270102_114049_initial.up,
    down: migration_20270102_114049_initial.down,
    name: '20270102_114049_initial'
  },
];
