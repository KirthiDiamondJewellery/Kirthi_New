import * as migration_20261202_104414_initial from './20261202_104414_initial';

export const migrations = [
  {
    up: migration_20261202_104414_initial.up,
    down: migration_20261202_104414_initial.down,
    name: '20261202_104414_initial'
  },
];
