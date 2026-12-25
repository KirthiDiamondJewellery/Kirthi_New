import * as migration_20261202_104414_initial from './20261202_104414_initial';
import * as migration_20261202_113027_ai_training from './20261202_113027_ai_training';
import * as migration_20261202_114505_admin_phase from './20261202_114505_admin_phase';
import * as migration_20261202_121801_review_fixes from './20261202_121801_review_fixes';
import * as migration_20261202_142021_gold_rate from './20261202_142021_gold_rate';
import * as migration_20261225_110843_stories_and_house_blocks from './20261225_110843_stories_and_house_blocks';

export const migrations = [
  {
    up: migration_20261202_104414_initial.up,
    down: migration_20261202_104414_initial.down,
    name: '20261202_104414_initial',
  },
  {
    up: migration_20261202_113027_ai_training.up,
    down: migration_20261202_113027_ai_training.down,
    name: '20261202_113027_ai_training',
  },
  {
    up: migration_20261202_114505_admin_phase.up,
    down: migration_20261202_114505_admin_phase.down,
    name: '20261202_114505_admin_phase',
  },
  {
    up: migration_20261202_121801_review_fixes.up,
    down: migration_20261202_121801_review_fixes.down,
    name: '20261202_121801_review_fixes',
  },
  {
    up: migration_20261202_142021_gold_rate.up,
    down: migration_20261202_142021_gold_rate.down,
    name: '20261202_142021_gold_rate',
  },
  {
    up: migration_20261225_110843_stories_and_house_blocks.up,
    down: migration_20261225_110843_stories_and_house_blocks.down,
    name: '20261225_110843_stories_and_house_blocks'
  },
];
