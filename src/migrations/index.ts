import * as migration_20261226_002018_initial from './20261226_002018_initial';
import * as migration_20270102_025448_people from './20270102_025448_people';
import * as migration_20261226_032442_orders from './20261226_032442_orders';

export const migrations = [
  {
    up: migration_20261226_002018_initial.up,
    down: migration_20261226_002018_initial.down,
    name: '20261226_002018_initial',
  },
  {
    up: migration_20261226_032442_orders.up,
    down: migration_20261226_032442_orders.down,
    name: '20261226_032442_orders'
  },
  {
    up: migration_20270102_025448_people.up,
    down: migration_20270102_025448_people.down,
    name: '20270102_025448_people'
  },
];
