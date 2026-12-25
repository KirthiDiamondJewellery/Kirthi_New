import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_pieces_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum_pieces_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_pieces_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_pieces_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_pieces_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_pieces_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_pieces_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_pieces_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_pieces_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_pieces_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_pieces_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_pieces_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_pieces_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_pieces_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_pieces_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_pieces_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__pieces_v_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum__pieces_v_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__pieces_v_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__pieces_v_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__pieces_v_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__pieces_v_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__pieces_v_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__pieces_v_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__pieces_v_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__pieces_v_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__pieces_v_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__pieces_v_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__pieces_v_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__pieces_v_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__pieces_v_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__pieces_v_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_collections_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum_collections_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_collections_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_collections_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_collections_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_collections_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_collections_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_collections_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_collections_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_collections_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_collections_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_collections_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_collections_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_collections_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_collections_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_collections_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__collections_v_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum__collections_v_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__collections_v_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__collections_v_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__collections_v_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__collections_v_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__collections_v_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__collections_v_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__collections_v_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__collections_v_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__collections_v_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__collections_v_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__collections_v_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__collections_v_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__collections_v_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__collections_v_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_journal_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum_journal_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_journal_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_journal_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_journal_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_journal_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_journal_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_journal_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_journal_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_journal_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_journal_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_journal_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_journal_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_journal_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_journal_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_journal_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__journal_v_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum__journal_v_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__journal_v_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__journal_v_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__journal_v_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__journal_v_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__journal_v_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__journal_v_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__journal_v_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__journal_v_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__journal_v_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__journal_v_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__journal_v_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__journal_v_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__journal_v_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__journal_v_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_bridal_stories_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum_bridal_stories_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_bridal_stories_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_bridal_stories_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_bridal_stories_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_bridal_stories_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_bridal_stories_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_bridal_stories_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_bridal_stories_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_bridal_stories_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_bridal_stories_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_bridal_stories_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_bridal_stories_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_bridal_stories_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_bridal_stories_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_bridal_stories_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__bridal_stories_v_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_case_studies_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum_case_studies_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_case_studies_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_case_studies_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_case_studies_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_case_studies_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_case_studies_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_case_studies_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_case_studies_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_case_studies_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_case_studies_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_case_studies_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_case_studies_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_case_studies_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_case_studies_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_case_studies_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__case_studies_v_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum__case_studies_v_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__case_studies_v_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__case_studies_v_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__case_studies_v_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__case_studies_v_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__case_studies_v_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__case_studies_v_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__case_studies_v_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__case_studies_v_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__case_studies_v_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__case_studies_v_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__case_studies_v_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__case_studies_v_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__case_studies_v_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__case_studies_v_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_pages_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum_pages_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_pages_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_pages_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_pages_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_pages_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_pages_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_pages_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_pages_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_pages_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_pages_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_pages_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_pages_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_pages_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_pages_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_pages_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__pages_v_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum__pages_v_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__pages_v_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__pages_v_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__pages_v_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__pages_v_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__pages_v_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__pages_v_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__pages_v_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__pages_v_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__pages_v_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__pages_v_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__pages_v_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__pages_v_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__pages_v_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__pages_v_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_boutiques_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum_boutiques_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_boutiques_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_boutiques_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_boutiques_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_boutiques_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_boutiques_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_boutiques_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_boutiques_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_boutiques_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_boutiques_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_boutiques_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_boutiques_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_boutiques_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_boutiques_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_boutiques_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__boutiques_v_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum__boutiques_v_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__boutiques_v_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__boutiques_v_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__boutiques_v_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__boutiques_v_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__boutiques_v_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__boutiques_v_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__boutiques_v_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__boutiques_v_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__boutiques_v_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__boutiques_v_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__boutiques_v_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__boutiques_v_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__boutiques_v_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__boutiques_v_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_home_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum_home_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_home_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_home_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_home_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_home_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_home_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_home_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_home_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_home_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_home_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_home_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum_home_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum_home_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum_home_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum_home_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__home_v_blocks_commission_selection_mode" AS ENUM('manual', 'latest', 'featured');
  CREATE TYPE "public"."enum__home_v_blocks_commission_selection_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__home_v_blocks_commission_selection_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__home_v_blocks_commission_selection_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__home_v_blocks_people_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__home_v_blocks_people_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__home_v_blocks_people_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__home_v_blocks_people_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__home_v_blocks_timeline_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__home_v_blocks_timeline_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__home_v_blocks_timeline_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__home_v_blocks_timeline_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TYPE "public"."enum__home_v_blocks_techniques_mode" AS ENUM('all', 'manual');
  CREATE TYPE "public"."enum__home_v_blocks_techniques_width" AS ENUM('text', 'wide', 'full');
  CREATE TYPE "public"."enum__home_v_blocks_techniques_alignment" AS ENUM('start', 'center', 'end');
  CREATE TYPE "public"."enum__home_v_blocks_techniques_tone" AS ENUM('page', 'deep', 'stone');
  CREATE TABLE "pieces_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_pieces_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum_pieces_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum_pieces_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum_pieces_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "pieces_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_pieces_blocks_people_mode" DEFAULT 'all',
  	"width" "enum_pieces_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum_pieces_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum_pieces_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "pieces_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_pieces_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum_pieces_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum_pieces_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum_pieces_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "pieces_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_pieces_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum_pieces_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum_pieces_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum_pieces_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pieces_v_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__pieces_v_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum__pieces_v_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum__pieces_v_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum__pieces_v_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pieces_v_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__pieces_v_blocks_people_mode" DEFAULT 'all',
  	"width" "enum__pieces_v_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum__pieces_v_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum__pieces_v_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pieces_v_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__pieces_v_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum__pieces_v_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum__pieces_v_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum__pieces_v_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pieces_v_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__pieces_v_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum__pieces_v_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum__pieces_v_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum__pieces_v_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "collections_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_collections_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum_collections_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum_collections_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum_collections_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "collections_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_collections_blocks_people_mode" DEFAULT 'all',
  	"width" "enum_collections_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum_collections_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum_collections_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "collections_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_collections_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum_collections_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum_collections_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum_collections_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "collections_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_collections_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum_collections_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum_collections_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum_collections_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "_collections_v_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__collections_v_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum__collections_v_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum__collections_v_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum__collections_v_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_collections_v_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__collections_v_blocks_people_mode" DEFAULT 'all',
  	"width" "enum__collections_v_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum__collections_v_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum__collections_v_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_collections_v_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__collections_v_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum__collections_v_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum__collections_v_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum__collections_v_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_collections_v_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__collections_v_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum__collections_v_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum__collections_v_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum__collections_v_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "journal_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_journal_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum_journal_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum_journal_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum_journal_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "journal_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_journal_blocks_people_mode" DEFAULT 'all',
  	"width" "enum_journal_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum_journal_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum_journal_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "journal_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_journal_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum_journal_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum_journal_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum_journal_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "journal_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_journal_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum_journal_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum_journal_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum_journal_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "_journal_v_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__journal_v_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum__journal_v_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum__journal_v_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum__journal_v_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_journal_v_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__journal_v_blocks_people_mode" DEFAULT 'all',
  	"width" "enum__journal_v_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum__journal_v_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum__journal_v_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_journal_v_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__journal_v_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum__journal_v_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum__journal_v_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum__journal_v_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_journal_v_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__journal_v_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum__journal_v_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum__journal_v_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum__journal_v_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "bridal_stories_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_bridal_stories_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum_bridal_stories_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum_bridal_stories_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum_bridal_stories_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "bridal_stories_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_bridal_stories_blocks_people_mode" DEFAULT 'all',
  	"width" "enum_bridal_stories_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum_bridal_stories_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum_bridal_stories_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "bridal_stories_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_bridal_stories_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum_bridal_stories_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum_bridal_stories_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum_bridal_stories_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "bridal_stories_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_bridal_stories_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum_bridal_stories_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum_bridal_stories_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum_bridal_stories_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "_bridal_stories_v_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__bridal_stories_v_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum__bridal_stories_v_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum__bridal_stories_v_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum__bridal_stories_v_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_bridal_stories_v_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__bridal_stories_v_blocks_people_mode" DEFAULT 'all',
  	"width" "enum__bridal_stories_v_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum__bridal_stories_v_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum__bridal_stories_v_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_bridal_stories_v_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__bridal_stories_v_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum__bridal_stories_v_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum__bridal_stories_v_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum__bridal_stories_v_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_bridal_stories_v_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__bridal_stories_v_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum__bridal_stories_v_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum__bridal_stories_v_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum__bridal_stories_v_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "case_studies_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_case_studies_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum_case_studies_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum_case_studies_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum_case_studies_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "case_studies_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_case_studies_blocks_people_mode" DEFAULT 'all',
  	"width" "enum_case_studies_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum_case_studies_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum_case_studies_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "case_studies_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_case_studies_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum_case_studies_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum_case_studies_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum_case_studies_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "case_studies_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_case_studies_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum_case_studies_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum_case_studies_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum_case_studies_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "_case_studies_v_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__case_studies_v_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum__case_studies_v_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum__case_studies_v_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum__case_studies_v_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_case_studies_v_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__case_studies_v_blocks_people_mode" DEFAULT 'all',
  	"width" "enum__case_studies_v_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum__case_studies_v_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum__case_studies_v_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_case_studies_v_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__case_studies_v_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum__case_studies_v_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum__case_studies_v_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum__case_studies_v_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_case_studies_v_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__case_studies_v_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum__case_studies_v_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum__case_studies_v_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum__case_studies_v_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "pages_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_pages_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum_pages_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum_pages_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum_pages_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "pages_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_pages_blocks_people_mode" DEFAULT 'all',
  	"width" "enum_pages_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum_pages_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum_pages_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "pages_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_pages_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum_pages_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum_pages_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum_pages_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "pages_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_pages_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum_pages_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum_pages_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum_pages_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__pages_v_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum__pages_v_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum__pages_v_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum__pages_v_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__pages_v_blocks_people_mode" DEFAULT 'all',
  	"width" "enum__pages_v_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum__pages_v_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum__pages_v_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__pages_v_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum__pages_v_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum__pages_v_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum__pages_v_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__pages_v_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum__pages_v_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum__pages_v_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum__pages_v_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "boutiques_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_boutiques_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum_boutiques_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum_boutiques_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum_boutiques_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "boutiques_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_boutiques_blocks_people_mode" DEFAULT 'all',
  	"width" "enum_boutiques_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum_boutiques_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum_boutiques_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "boutiques_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_boutiques_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum_boutiques_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum_boutiques_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum_boutiques_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "boutiques_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_boutiques_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum_boutiques_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum_boutiques_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum_boutiques_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "_boutiques_v_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__boutiques_v_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum__boutiques_v_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum__boutiques_v_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum__boutiques_v_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_boutiques_v_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__boutiques_v_blocks_people_mode" DEFAULT 'all',
  	"width" "enum__boutiques_v_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum__boutiques_v_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum__boutiques_v_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_boutiques_v_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__boutiques_v_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum__boutiques_v_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum__boutiques_v_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum__boutiques_v_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_boutiques_v_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__boutiques_v_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum__boutiques_v_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum__boutiques_v_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum__boutiques_v_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "home_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_home_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum_home_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum_home_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum_home_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "home_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_home_blocks_people_mode" DEFAULT 'all',
  	"width" "enum_home_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum_home_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum_home_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "home_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_home_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum_home_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum_home_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum_home_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "home_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum_home_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum_home_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum_home_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum_home_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"block_name" varchar
  );
  
  CREATE TABLE "_home_v_blocks_commission_selection" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__home_v_blocks_commission_selection_mode" DEFAULT 'manual',
  	"limit" numeric DEFAULT 6,
  	"width" "enum__home_v_blocks_commission_selection_width" DEFAULT 'text',
  	"alignment" "enum__home_v_blocks_commission_selection_alignment" DEFAULT 'start',
  	"tone" "enum__home_v_blocks_commission_selection_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_home_v_blocks_people" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__home_v_blocks_people_mode" DEFAULT 'all',
  	"width" "enum__home_v_blocks_people_width" DEFAULT 'text',
  	"alignment" "enum__home_v_blocks_people_alignment" DEFAULT 'start',
  	"tone" "enum__home_v_blocks_people_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_home_v_blocks_timeline" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__home_v_blocks_timeline_mode" DEFAULT 'all',
  	"width" "enum__home_v_blocks_timeline_width" DEFAULT 'text',
  	"alignment" "enum__home_v_blocks_timeline_alignment" DEFAULT 'start',
  	"tone" "enum__home_v_blocks_timeline_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_home_v_blocks_techniques" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"mode" "enum__home_v_blocks_techniques_mode" DEFAULT 'all',
  	"width" "enum__home_v_blocks_techniques_width" DEFAULT 'text',
  	"alignment" "enum__home_v_blocks_techniques_alignment" DEFAULT 'start',
  	"tone" "enum__home_v_blocks_techniques_tone" DEFAULT 'page',
  	"caption" varchar,
  	"credit" varchar,
  	"hidden" boolean,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  ALTER TABLE "home" ALTER COLUMN "kicker" SET DEFAULT 'A bespoke diamond jewellery house in Kochi and Calicut, established in 2006.';
  ALTER TABLE "home" ALTER COLUMN "prompt_title" SET DEFAULT 'Choose a part of the necklace.';
  ALTER TABLE "home" ALTER COLUMN "prompt_text" SET DEFAULT 'Each one opens a different part of the house.';
  ALTER TABLE "_home_v" ALTER COLUMN "version_kicker" SET DEFAULT 'A bespoke diamond jewellery house in Kochi and Calicut, established in 2006.';
  ALTER TABLE "_home_v" ALTER COLUMN "version_prompt_title" SET DEFAULT 'Choose a part of the necklace.';
  ALTER TABLE "_home_v" ALTER COLUMN "version_prompt_text" SET DEFAULT 'Each one opens a different part of the house.';
  ALTER TABLE "pieces_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "pieces_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "pieces_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "pieces_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "_pieces_v_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "_pieces_v_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "_pieces_v_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "_pieces_v_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "collections_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "collections_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "collections_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "collections_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "_collections_v_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "_collections_v_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "_collections_v_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "_collections_v_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "journal_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "journal_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "journal_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "journal_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "_journal_v_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "_journal_v_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "_journal_v_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "_journal_v_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "bridal_stories_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "bridal_stories_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "bridal_stories_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "bridal_stories_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "_bridal_stories_v_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "_bridal_stories_v_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "_bridal_stories_v_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "_bridal_stories_v_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "case_studies_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "case_studies_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "case_studies_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "case_studies_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "_case_studies_v_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "_case_studies_v_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "_case_studies_v_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "_case_studies_v_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "pages_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "pages_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "pages_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "pages_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "_pages_v_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "_pages_v_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "_pages_v_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "_pages_v_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "boutiques_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "boutiques_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "boutiques_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "_boutiques_v_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "_boutiques_v_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "_boutiques_v_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "home_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "home_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "home_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "home_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "_home_v_rels" ADD COLUMN "case_studies_id" integer;
  ALTER TABLE "_home_v_rels" ADD COLUMN "people_id" integer;
  ALTER TABLE "_home_v_rels" ADD COLUMN "timeline_id" integer;
  ALTER TABLE "_home_v_rels" ADD COLUMN "techniques_id" integer;
  ALTER TABLE "pieces_blocks_commission_selection" ADD CONSTRAINT "pieces_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pieces_blocks_people" ADD CONSTRAINT "pieces_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pieces_blocks_timeline" ADD CONSTRAINT "pieces_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pieces_blocks_techniques" ADD CONSTRAINT "pieces_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_blocks_commission_selection" ADD CONSTRAINT "_pieces_v_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pieces_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_blocks_people" ADD CONSTRAINT "_pieces_v_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pieces_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_blocks_timeline" ADD CONSTRAINT "_pieces_v_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pieces_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_blocks_techniques" ADD CONSTRAINT "_pieces_v_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pieces_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "collections_blocks_commission_selection" ADD CONSTRAINT "collections_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "collections_blocks_people" ADD CONSTRAINT "collections_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "collections_blocks_timeline" ADD CONSTRAINT "collections_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "collections_blocks_techniques" ADD CONSTRAINT "collections_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_collections_v_blocks_commission_selection" ADD CONSTRAINT "_collections_v_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_collections_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_collections_v_blocks_people" ADD CONSTRAINT "_collections_v_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_collections_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_collections_v_blocks_timeline" ADD CONSTRAINT "_collections_v_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_collections_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_collections_v_blocks_techniques" ADD CONSTRAINT "_collections_v_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_collections_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_blocks_commission_selection" ADD CONSTRAINT "journal_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_blocks_people" ADD CONSTRAINT "journal_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_blocks_timeline" ADD CONSTRAINT "journal_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_blocks_techniques" ADD CONSTRAINT "journal_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_blocks_commission_selection" ADD CONSTRAINT "_journal_v_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_journal_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_blocks_people" ADD CONSTRAINT "_journal_v_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_journal_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_blocks_timeline" ADD CONSTRAINT "_journal_v_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_journal_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_blocks_techniques" ADD CONSTRAINT "_journal_v_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_journal_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_blocks_commission_selection" ADD CONSTRAINT "bridal_stories_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_blocks_people" ADD CONSTRAINT "bridal_stories_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_blocks_timeline" ADD CONSTRAINT "bridal_stories_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_blocks_techniques" ADD CONSTRAINT "bridal_stories_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_blocks_commission_selection" ADD CONSTRAINT "_bridal_stories_v_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bridal_stories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_blocks_people" ADD CONSTRAINT "_bridal_stories_v_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bridal_stories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_blocks_timeline" ADD CONSTRAINT "_bridal_stories_v_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bridal_stories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_blocks_techniques" ADD CONSTRAINT "_bridal_stories_v_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bridal_stories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_blocks_commission_selection" ADD CONSTRAINT "case_studies_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_blocks_people" ADD CONSTRAINT "case_studies_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_blocks_timeline" ADD CONSTRAINT "case_studies_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_blocks_techniques" ADD CONSTRAINT "case_studies_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v_blocks_commission_selection" ADD CONSTRAINT "_case_studies_v_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_case_studies_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v_blocks_people" ADD CONSTRAINT "_case_studies_v_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_case_studies_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v_blocks_timeline" ADD CONSTRAINT "_case_studies_v_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_case_studies_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v_blocks_techniques" ADD CONSTRAINT "_case_studies_v_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_case_studies_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_blocks_commission_selection" ADD CONSTRAINT "pages_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_blocks_people" ADD CONSTRAINT "pages_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_blocks_timeline" ADD CONSTRAINT "pages_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_blocks_techniques" ADD CONSTRAINT "pages_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_commission_selection" ADD CONSTRAINT "_pages_v_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_people" ADD CONSTRAINT "_pages_v_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_timeline" ADD CONSTRAINT "_pages_v_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_techniques" ADD CONSTRAINT "_pages_v_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_blocks_commission_selection" ADD CONSTRAINT "boutiques_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_blocks_people" ADD CONSTRAINT "boutiques_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_blocks_timeline" ADD CONSTRAINT "boutiques_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_blocks_techniques" ADD CONSTRAINT "boutiques_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_blocks_commission_selection" ADD CONSTRAINT "_boutiques_v_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_boutiques_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_blocks_people" ADD CONSTRAINT "_boutiques_v_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_boutiques_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_blocks_timeline" ADD CONSTRAINT "_boutiques_v_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_boutiques_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_blocks_techniques" ADD CONSTRAINT "_boutiques_v_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_boutiques_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_blocks_commission_selection" ADD CONSTRAINT "home_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_blocks_people" ADD CONSTRAINT "home_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_blocks_timeline" ADD CONSTRAINT "home_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_blocks_techniques" ADD CONSTRAINT "home_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_blocks_commission_selection" ADD CONSTRAINT "_home_v_blocks_commission_selection_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_home_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_blocks_people" ADD CONSTRAINT "_home_v_blocks_people_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_home_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_blocks_timeline" ADD CONSTRAINT "_home_v_blocks_timeline_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_home_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_blocks_techniques" ADD CONSTRAINT "_home_v_blocks_techniques_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_home_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pieces_blocks_commission_selection_order_idx" ON "pieces_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "pieces_blocks_commission_selection_parent_id_idx" ON "pieces_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "pieces_blocks_commission_selection_path_idx" ON "pieces_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "pieces_blocks_people_order_idx" ON "pieces_blocks_people" USING btree ("_order");
  CREATE INDEX "pieces_blocks_people_parent_id_idx" ON "pieces_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "pieces_blocks_people_path_idx" ON "pieces_blocks_people" USING btree ("_path");
  CREATE INDEX "pieces_blocks_timeline_order_idx" ON "pieces_blocks_timeline" USING btree ("_order");
  CREATE INDEX "pieces_blocks_timeline_parent_id_idx" ON "pieces_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "pieces_blocks_timeline_path_idx" ON "pieces_blocks_timeline" USING btree ("_path");
  CREATE INDEX "pieces_blocks_techniques_order_idx" ON "pieces_blocks_techniques" USING btree ("_order");
  CREATE INDEX "pieces_blocks_techniques_parent_id_idx" ON "pieces_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "pieces_blocks_techniques_path_idx" ON "pieces_blocks_techniques" USING btree ("_path");
  CREATE INDEX "_pieces_v_blocks_commission_selection_order_idx" ON "_pieces_v_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "_pieces_v_blocks_commission_selection_parent_id_idx" ON "_pieces_v_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "_pieces_v_blocks_commission_selection_path_idx" ON "_pieces_v_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "_pieces_v_blocks_people_order_idx" ON "_pieces_v_blocks_people" USING btree ("_order");
  CREATE INDEX "_pieces_v_blocks_people_parent_id_idx" ON "_pieces_v_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "_pieces_v_blocks_people_path_idx" ON "_pieces_v_blocks_people" USING btree ("_path");
  CREATE INDEX "_pieces_v_blocks_timeline_order_idx" ON "_pieces_v_blocks_timeline" USING btree ("_order");
  CREATE INDEX "_pieces_v_blocks_timeline_parent_id_idx" ON "_pieces_v_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "_pieces_v_blocks_timeline_path_idx" ON "_pieces_v_blocks_timeline" USING btree ("_path");
  CREATE INDEX "_pieces_v_blocks_techniques_order_idx" ON "_pieces_v_blocks_techniques" USING btree ("_order");
  CREATE INDEX "_pieces_v_blocks_techniques_parent_id_idx" ON "_pieces_v_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "_pieces_v_blocks_techniques_path_idx" ON "_pieces_v_blocks_techniques" USING btree ("_path");
  CREATE INDEX "collections_blocks_commission_selection_order_idx" ON "collections_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "collections_blocks_commission_selection_parent_id_idx" ON "collections_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "collections_blocks_commission_selection_path_idx" ON "collections_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "collections_blocks_people_order_idx" ON "collections_blocks_people" USING btree ("_order");
  CREATE INDEX "collections_blocks_people_parent_id_idx" ON "collections_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "collections_blocks_people_path_idx" ON "collections_blocks_people" USING btree ("_path");
  CREATE INDEX "collections_blocks_timeline_order_idx" ON "collections_blocks_timeline" USING btree ("_order");
  CREATE INDEX "collections_blocks_timeline_parent_id_idx" ON "collections_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "collections_blocks_timeline_path_idx" ON "collections_blocks_timeline" USING btree ("_path");
  CREATE INDEX "collections_blocks_techniques_order_idx" ON "collections_blocks_techniques" USING btree ("_order");
  CREATE INDEX "collections_blocks_techniques_parent_id_idx" ON "collections_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "collections_blocks_techniques_path_idx" ON "collections_blocks_techniques" USING btree ("_path");
  CREATE INDEX "_collections_v_blocks_commission_selection_order_idx" ON "_collections_v_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "_collections_v_blocks_commission_selection_parent_id_idx" ON "_collections_v_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "_collections_v_blocks_commission_selection_path_idx" ON "_collections_v_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "_collections_v_blocks_people_order_idx" ON "_collections_v_blocks_people" USING btree ("_order");
  CREATE INDEX "_collections_v_blocks_people_parent_id_idx" ON "_collections_v_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "_collections_v_blocks_people_path_idx" ON "_collections_v_blocks_people" USING btree ("_path");
  CREATE INDEX "_collections_v_blocks_timeline_order_idx" ON "_collections_v_blocks_timeline" USING btree ("_order");
  CREATE INDEX "_collections_v_blocks_timeline_parent_id_idx" ON "_collections_v_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "_collections_v_blocks_timeline_path_idx" ON "_collections_v_blocks_timeline" USING btree ("_path");
  CREATE INDEX "_collections_v_blocks_techniques_order_idx" ON "_collections_v_blocks_techniques" USING btree ("_order");
  CREATE INDEX "_collections_v_blocks_techniques_parent_id_idx" ON "_collections_v_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "_collections_v_blocks_techniques_path_idx" ON "_collections_v_blocks_techniques" USING btree ("_path");
  CREATE INDEX "journal_blocks_commission_selection_order_idx" ON "journal_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "journal_blocks_commission_selection_parent_id_idx" ON "journal_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "journal_blocks_commission_selection_path_idx" ON "journal_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "journal_blocks_people_order_idx" ON "journal_blocks_people" USING btree ("_order");
  CREATE INDEX "journal_blocks_people_parent_id_idx" ON "journal_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "journal_blocks_people_path_idx" ON "journal_blocks_people" USING btree ("_path");
  CREATE INDEX "journal_blocks_timeline_order_idx" ON "journal_blocks_timeline" USING btree ("_order");
  CREATE INDEX "journal_blocks_timeline_parent_id_idx" ON "journal_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "journal_blocks_timeline_path_idx" ON "journal_blocks_timeline" USING btree ("_path");
  CREATE INDEX "journal_blocks_techniques_order_idx" ON "journal_blocks_techniques" USING btree ("_order");
  CREATE INDEX "journal_blocks_techniques_parent_id_idx" ON "journal_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "journal_blocks_techniques_path_idx" ON "journal_blocks_techniques" USING btree ("_path");
  CREATE INDEX "_journal_v_blocks_commission_selection_order_idx" ON "_journal_v_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "_journal_v_blocks_commission_selection_parent_id_idx" ON "_journal_v_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "_journal_v_blocks_commission_selection_path_idx" ON "_journal_v_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "_journal_v_blocks_people_order_idx" ON "_journal_v_blocks_people" USING btree ("_order");
  CREATE INDEX "_journal_v_blocks_people_parent_id_idx" ON "_journal_v_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "_journal_v_blocks_people_path_idx" ON "_journal_v_blocks_people" USING btree ("_path");
  CREATE INDEX "_journal_v_blocks_timeline_order_idx" ON "_journal_v_blocks_timeline" USING btree ("_order");
  CREATE INDEX "_journal_v_blocks_timeline_parent_id_idx" ON "_journal_v_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "_journal_v_blocks_timeline_path_idx" ON "_journal_v_blocks_timeline" USING btree ("_path");
  CREATE INDEX "_journal_v_blocks_techniques_order_idx" ON "_journal_v_blocks_techniques" USING btree ("_order");
  CREATE INDEX "_journal_v_blocks_techniques_parent_id_idx" ON "_journal_v_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "_journal_v_blocks_techniques_path_idx" ON "_journal_v_blocks_techniques" USING btree ("_path");
  CREATE INDEX "bridal_stories_blocks_commission_selection_order_idx" ON "bridal_stories_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "bridal_stories_blocks_commission_selection_parent_id_idx" ON "bridal_stories_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "bridal_stories_blocks_commission_selection_path_idx" ON "bridal_stories_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "bridal_stories_blocks_people_order_idx" ON "bridal_stories_blocks_people" USING btree ("_order");
  CREATE INDEX "bridal_stories_blocks_people_parent_id_idx" ON "bridal_stories_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "bridal_stories_blocks_people_path_idx" ON "bridal_stories_blocks_people" USING btree ("_path");
  CREATE INDEX "bridal_stories_blocks_timeline_order_idx" ON "bridal_stories_blocks_timeline" USING btree ("_order");
  CREATE INDEX "bridal_stories_blocks_timeline_parent_id_idx" ON "bridal_stories_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "bridal_stories_blocks_timeline_path_idx" ON "bridal_stories_blocks_timeline" USING btree ("_path");
  CREATE INDEX "bridal_stories_blocks_techniques_order_idx" ON "bridal_stories_blocks_techniques" USING btree ("_order");
  CREATE INDEX "bridal_stories_blocks_techniques_parent_id_idx" ON "bridal_stories_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "bridal_stories_blocks_techniques_path_idx" ON "bridal_stories_blocks_techniques" USING btree ("_path");
  CREATE INDEX "_bridal_stories_v_blocks_commission_selection_order_idx" ON "_bridal_stories_v_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "_bridal_stories_v_blocks_commission_selection_parent_id_idx" ON "_bridal_stories_v_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "_bridal_stories_v_blocks_commission_selection_path_idx" ON "_bridal_stories_v_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "_bridal_stories_v_blocks_people_order_idx" ON "_bridal_stories_v_blocks_people" USING btree ("_order");
  CREATE INDEX "_bridal_stories_v_blocks_people_parent_id_idx" ON "_bridal_stories_v_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "_bridal_stories_v_blocks_people_path_idx" ON "_bridal_stories_v_blocks_people" USING btree ("_path");
  CREATE INDEX "_bridal_stories_v_blocks_timeline_order_idx" ON "_bridal_stories_v_blocks_timeline" USING btree ("_order");
  CREATE INDEX "_bridal_stories_v_blocks_timeline_parent_id_idx" ON "_bridal_stories_v_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "_bridal_stories_v_blocks_timeline_path_idx" ON "_bridal_stories_v_blocks_timeline" USING btree ("_path");
  CREATE INDEX "_bridal_stories_v_blocks_techniques_order_idx" ON "_bridal_stories_v_blocks_techniques" USING btree ("_order");
  CREATE INDEX "_bridal_stories_v_blocks_techniques_parent_id_idx" ON "_bridal_stories_v_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "_bridal_stories_v_blocks_techniques_path_idx" ON "_bridal_stories_v_blocks_techniques" USING btree ("_path");
  CREATE INDEX "case_studies_blocks_commission_selection_order_idx" ON "case_studies_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "case_studies_blocks_commission_selection_parent_id_idx" ON "case_studies_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "case_studies_blocks_commission_selection_path_idx" ON "case_studies_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "case_studies_blocks_people_order_idx" ON "case_studies_blocks_people" USING btree ("_order");
  CREATE INDEX "case_studies_blocks_people_parent_id_idx" ON "case_studies_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "case_studies_blocks_people_path_idx" ON "case_studies_blocks_people" USING btree ("_path");
  CREATE INDEX "case_studies_blocks_timeline_order_idx" ON "case_studies_blocks_timeline" USING btree ("_order");
  CREATE INDEX "case_studies_blocks_timeline_parent_id_idx" ON "case_studies_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "case_studies_blocks_timeline_path_idx" ON "case_studies_blocks_timeline" USING btree ("_path");
  CREATE INDEX "case_studies_blocks_techniques_order_idx" ON "case_studies_blocks_techniques" USING btree ("_order");
  CREATE INDEX "case_studies_blocks_techniques_parent_id_idx" ON "case_studies_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "case_studies_blocks_techniques_path_idx" ON "case_studies_blocks_techniques" USING btree ("_path");
  CREATE INDEX "_case_studies_v_blocks_commission_selection_order_idx" ON "_case_studies_v_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "_case_studies_v_blocks_commission_selection_parent_id_idx" ON "_case_studies_v_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "_case_studies_v_blocks_commission_selection_path_idx" ON "_case_studies_v_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "_case_studies_v_blocks_people_order_idx" ON "_case_studies_v_blocks_people" USING btree ("_order");
  CREATE INDEX "_case_studies_v_blocks_people_parent_id_idx" ON "_case_studies_v_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "_case_studies_v_blocks_people_path_idx" ON "_case_studies_v_blocks_people" USING btree ("_path");
  CREATE INDEX "_case_studies_v_blocks_timeline_order_idx" ON "_case_studies_v_blocks_timeline" USING btree ("_order");
  CREATE INDEX "_case_studies_v_blocks_timeline_parent_id_idx" ON "_case_studies_v_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "_case_studies_v_blocks_timeline_path_idx" ON "_case_studies_v_blocks_timeline" USING btree ("_path");
  CREATE INDEX "_case_studies_v_blocks_techniques_order_idx" ON "_case_studies_v_blocks_techniques" USING btree ("_order");
  CREATE INDEX "_case_studies_v_blocks_techniques_parent_id_idx" ON "_case_studies_v_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "_case_studies_v_blocks_techniques_path_idx" ON "_case_studies_v_blocks_techniques" USING btree ("_path");
  CREATE INDEX "pages_blocks_commission_selection_order_idx" ON "pages_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "pages_blocks_commission_selection_parent_id_idx" ON "pages_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_commission_selection_path_idx" ON "pages_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "pages_blocks_people_order_idx" ON "pages_blocks_people" USING btree ("_order");
  CREATE INDEX "pages_blocks_people_parent_id_idx" ON "pages_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_people_path_idx" ON "pages_blocks_people" USING btree ("_path");
  CREATE INDEX "pages_blocks_timeline_order_idx" ON "pages_blocks_timeline" USING btree ("_order");
  CREATE INDEX "pages_blocks_timeline_parent_id_idx" ON "pages_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_timeline_path_idx" ON "pages_blocks_timeline" USING btree ("_path");
  CREATE INDEX "pages_blocks_techniques_order_idx" ON "pages_blocks_techniques" USING btree ("_order");
  CREATE INDEX "pages_blocks_techniques_parent_id_idx" ON "pages_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_techniques_path_idx" ON "pages_blocks_techniques" USING btree ("_path");
  CREATE INDEX "_pages_v_blocks_commission_selection_order_idx" ON "_pages_v_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_commission_selection_parent_id_idx" ON "_pages_v_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_commission_selection_path_idx" ON "_pages_v_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "_pages_v_blocks_people_order_idx" ON "_pages_v_blocks_people" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_people_parent_id_idx" ON "_pages_v_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_people_path_idx" ON "_pages_v_blocks_people" USING btree ("_path");
  CREATE INDEX "_pages_v_blocks_timeline_order_idx" ON "_pages_v_blocks_timeline" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_timeline_parent_id_idx" ON "_pages_v_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_timeline_path_idx" ON "_pages_v_blocks_timeline" USING btree ("_path");
  CREATE INDEX "_pages_v_blocks_techniques_order_idx" ON "_pages_v_blocks_techniques" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_techniques_parent_id_idx" ON "_pages_v_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_techniques_path_idx" ON "_pages_v_blocks_techniques" USING btree ("_path");
  CREATE INDEX "boutiques_blocks_commission_selection_order_idx" ON "boutiques_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "boutiques_blocks_commission_selection_parent_id_idx" ON "boutiques_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "boutiques_blocks_commission_selection_path_idx" ON "boutiques_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "boutiques_blocks_people_order_idx" ON "boutiques_blocks_people" USING btree ("_order");
  CREATE INDEX "boutiques_blocks_people_parent_id_idx" ON "boutiques_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "boutiques_blocks_people_path_idx" ON "boutiques_blocks_people" USING btree ("_path");
  CREATE INDEX "boutiques_blocks_timeline_order_idx" ON "boutiques_blocks_timeline" USING btree ("_order");
  CREATE INDEX "boutiques_blocks_timeline_parent_id_idx" ON "boutiques_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "boutiques_blocks_timeline_path_idx" ON "boutiques_blocks_timeline" USING btree ("_path");
  CREATE INDEX "boutiques_blocks_techniques_order_idx" ON "boutiques_blocks_techniques" USING btree ("_order");
  CREATE INDEX "boutiques_blocks_techniques_parent_id_idx" ON "boutiques_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "boutiques_blocks_techniques_path_idx" ON "boutiques_blocks_techniques" USING btree ("_path");
  CREATE INDEX "_boutiques_v_blocks_commission_selection_order_idx" ON "_boutiques_v_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "_boutiques_v_blocks_commission_selection_parent_id_idx" ON "_boutiques_v_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "_boutiques_v_blocks_commission_selection_path_idx" ON "_boutiques_v_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "_boutiques_v_blocks_people_order_idx" ON "_boutiques_v_blocks_people" USING btree ("_order");
  CREATE INDEX "_boutiques_v_blocks_people_parent_id_idx" ON "_boutiques_v_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "_boutiques_v_blocks_people_path_idx" ON "_boutiques_v_blocks_people" USING btree ("_path");
  CREATE INDEX "_boutiques_v_blocks_timeline_order_idx" ON "_boutiques_v_blocks_timeline" USING btree ("_order");
  CREATE INDEX "_boutiques_v_blocks_timeline_parent_id_idx" ON "_boutiques_v_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "_boutiques_v_blocks_timeline_path_idx" ON "_boutiques_v_blocks_timeline" USING btree ("_path");
  CREATE INDEX "_boutiques_v_blocks_techniques_order_idx" ON "_boutiques_v_blocks_techniques" USING btree ("_order");
  CREATE INDEX "_boutiques_v_blocks_techniques_parent_id_idx" ON "_boutiques_v_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "_boutiques_v_blocks_techniques_path_idx" ON "_boutiques_v_blocks_techniques" USING btree ("_path");
  CREATE INDEX "home_blocks_commission_selection_order_idx" ON "home_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "home_blocks_commission_selection_parent_id_idx" ON "home_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "home_blocks_commission_selection_path_idx" ON "home_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "home_blocks_people_order_idx" ON "home_blocks_people" USING btree ("_order");
  CREATE INDEX "home_blocks_people_parent_id_idx" ON "home_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "home_blocks_people_path_idx" ON "home_blocks_people" USING btree ("_path");
  CREATE INDEX "home_blocks_timeline_order_idx" ON "home_blocks_timeline" USING btree ("_order");
  CREATE INDEX "home_blocks_timeline_parent_id_idx" ON "home_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "home_blocks_timeline_path_idx" ON "home_blocks_timeline" USING btree ("_path");
  CREATE INDEX "home_blocks_techniques_order_idx" ON "home_blocks_techniques" USING btree ("_order");
  CREATE INDEX "home_blocks_techniques_parent_id_idx" ON "home_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "home_blocks_techniques_path_idx" ON "home_blocks_techniques" USING btree ("_path");
  CREATE INDEX "_home_v_blocks_commission_selection_order_idx" ON "_home_v_blocks_commission_selection" USING btree ("_order");
  CREATE INDEX "_home_v_blocks_commission_selection_parent_id_idx" ON "_home_v_blocks_commission_selection" USING btree ("_parent_id");
  CREATE INDEX "_home_v_blocks_commission_selection_path_idx" ON "_home_v_blocks_commission_selection" USING btree ("_path");
  CREATE INDEX "_home_v_blocks_people_order_idx" ON "_home_v_blocks_people" USING btree ("_order");
  CREATE INDEX "_home_v_blocks_people_parent_id_idx" ON "_home_v_blocks_people" USING btree ("_parent_id");
  CREATE INDEX "_home_v_blocks_people_path_idx" ON "_home_v_blocks_people" USING btree ("_path");
  CREATE INDEX "_home_v_blocks_timeline_order_idx" ON "_home_v_blocks_timeline" USING btree ("_order");
  CREATE INDEX "_home_v_blocks_timeline_parent_id_idx" ON "_home_v_blocks_timeline" USING btree ("_parent_id");
  CREATE INDEX "_home_v_blocks_timeline_path_idx" ON "_home_v_blocks_timeline" USING btree ("_path");
  CREATE INDEX "_home_v_blocks_techniques_order_idx" ON "_home_v_blocks_techniques" USING btree ("_order");
  CREATE INDEX "_home_v_blocks_techniques_parent_id_idx" ON "_home_v_blocks_techniques" USING btree ("_parent_id");
  CREATE INDEX "_home_v_blocks_techniques_path_idx" ON "_home_v_blocks_techniques" USING btree ("_path");
  ALTER TABLE "pieces_rels" ADD CONSTRAINT "pieces_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pieces_rels" ADD CONSTRAINT "pieces_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pieces_rels" ADD CONSTRAINT "pieces_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pieces_rels" ADD CONSTRAINT "pieces_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_rels" ADD CONSTRAINT "_pieces_v_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_rels" ADD CONSTRAINT "_pieces_v_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_rels" ADD CONSTRAINT "_pieces_v_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_rels" ADD CONSTRAINT "_pieces_v_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "collections_rels" ADD CONSTRAINT "collections_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "collections_rels" ADD CONSTRAINT "collections_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "collections_rels" ADD CONSTRAINT "collections_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "collections_rels" ADD CONSTRAINT "collections_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_collections_v_rels" ADD CONSTRAINT "_collections_v_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_collections_v_rels" ADD CONSTRAINT "_collections_v_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_collections_v_rels" ADD CONSTRAINT "_collections_v_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_collections_v_rels" ADD CONSTRAINT "_collections_v_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_rels" ADD CONSTRAINT "journal_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_rels" ADD CONSTRAINT "journal_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_rels" ADD CONSTRAINT "journal_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_rels" ADD CONSTRAINT "journal_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_rels" ADD CONSTRAINT "_journal_v_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_rels" ADD CONSTRAINT "_journal_v_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_rels" ADD CONSTRAINT "_journal_v_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_rels" ADD CONSTRAINT "_journal_v_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_rels" ADD CONSTRAINT "bridal_stories_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_rels" ADD CONSTRAINT "bridal_stories_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_rels" ADD CONSTRAINT "bridal_stories_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_rels" ADD CONSTRAINT "bridal_stories_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_rels" ADD CONSTRAINT "_bridal_stories_v_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_rels" ADD CONSTRAINT "_bridal_stories_v_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_rels" ADD CONSTRAINT "_bridal_stories_v_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_rels" ADD CONSTRAINT "_bridal_stories_v_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_rels" ADD CONSTRAINT "case_studies_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_rels" ADD CONSTRAINT "case_studies_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_rels" ADD CONSTRAINT "case_studies_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_rels" ADD CONSTRAINT "case_studies_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v_rels" ADD CONSTRAINT "_case_studies_v_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v_rels" ADD CONSTRAINT "_case_studies_v_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v_rels" ADD CONSTRAINT "_case_studies_v_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v_rels" ADD CONSTRAINT "_case_studies_v_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_rels" ADD CONSTRAINT "pages_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_rels" ADD CONSTRAINT "pages_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_rels" ADD CONSTRAINT "pages_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_rels" ADD CONSTRAINT "pages_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_rels" ADD CONSTRAINT "_pages_v_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_rels" ADD CONSTRAINT "_pages_v_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_rels" ADD CONSTRAINT "_pages_v_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_rels" ADD CONSTRAINT "_pages_v_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_rels" ADD CONSTRAINT "boutiques_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_rels" ADD CONSTRAINT "boutiques_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_rels" ADD CONSTRAINT "boutiques_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_rels" ADD CONSTRAINT "_boutiques_v_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_rels" ADD CONSTRAINT "_boutiques_v_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_rels" ADD CONSTRAINT "_boutiques_v_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_rels" ADD CONSTRAINT "home_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_rels" ADD CONSTRAINT "home_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_rels" ADD CONSTRAINT "home_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_rels" ADD CONSTRAINT "home_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_rels" ADD CONSTRAINT "_home_v_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_rels" ADD CONSTRAINT "_home_v_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_rels" ADD CONSTRAINT "_home_v_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v_rels" ADD CONSTRAINT "_home_v_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pieces_rels_case_studies_id_idx" ON "pieces_rels" USING btree ("case_studies_id");
  CREATE INDEX "pieces_rels_people_id_idx" ON "pieces_rels" USING btree ("people_id");
  CREATE INDEX "pieces_rels_timeline_id_idx" ON "pieces_rels" USING btree ("timeline_id");
  CREATE INDEX "pieces_rels_techniques_id_idx" ON "pieces_rels" USING btree ("techniques_id");
  CREATE INDEX "_pieces_v_rels_case_studies_id_idx" ON "_pieces_v_rels" USING btree ("case_studies_id");
  CREATE INDEX "_pieces_v_rels_people_id_idx" ON "_pieces_v_rels" USING btree ("people_id");
  CREATE INDEX "_pieces_v_rels_timeline_id_idx" ON "_pieces_v_rels" USING btree ("timeline_id");
  CREATE INDEX "_pieces_v_rels_techniques_id_idx" ON "_pieces_v_rels" USING btree ("techniques_id");
  CREATE INDEX "collections_rels_case_studies_id_idx" ON "collections_rels" USING btree ("case_studies_id");
  CREATE INDEX "collections_rels_people_id_idx" ON "collections_rels" USING btree ("people_id");
  CREATE INDEX "collections_rels_timeline_id_idx" ON "collections_rels" USING btree ("timeline_id");
  CREATE INDEX "collections_rels_techniques_id_idx" ON "collections_rels" USING btree ("techniques_id");
  CREATE INDEX "_collections_v_rels_case_studies_id_idx" ON "_collections_v_rels" USING btree ("case_studies_id");
  CREATE INDEX "_collections_v_rels_people_id_idx" ON "_collections_v_rels" USING btree ("people_id");
  CREATE INDEX "_collections_v_rels_timeline_id_idx" ON "_collections_v_rels" USING btree ("timeline_id");
  CREATE INDEX "_collections_v_rels_techniques_id_idx" ON "_collections_v_rels" USING btree ("techniques_id");
  CREATE INDEX "journal_rels_case_studies_id_idx" ON "journal_rels" USING btree ("case_studies_id");
  CREATE INDEX "journal_rels_people_id_idx" ON "journal_rels" USING btree ("people_id");
  CREATE INDEX "journal_rels_timeline_id_idx" ON "journal_rels" USING btree ("timeline_id");
  CREATE INDEX "journal_rels_techniques_id_idx" ON "journal_rels" USING btree ("techniques_id");
  CREATE INDEX "_journal_v_rels_case_studies_id_idx" ON "_journal_v_rels" USING btree ("case_studies_id");
  CREATE INDEX "_journal_v_rels_people_id_idx" ON "_journal_v_rels" USING btree ("people_id");
  CREATE INDEX "_journal_v_rels_timeline_id_idx" ON "_journal_v_rels" USING btree ("timeline_id");
  CREATE INDEX "_journal_v_rels_techniques_id_idx" ON "_journal_v_rels" USING btree ("techniques_id");
  CREATE INDEX "bridal_stories_rels_case_studies_id_idx" ON "bridal_stories_rels" USING btree ("case_studies_id");
  CREATE INDEX "bridal_stories_rels_people_id_idx" ON "bridal_stories_rels" USING btree ("people_id");
  CREATE INDEX "bridal_stories_rels_timeline_id_idx" ON "bridal_stories_rels" USING btree ("timeline_id");
  CREATE INDEX "bridal_stories_rels_techniques_id_idx" ON "bridal_stories_rels" USING btree ("techniques_id");
  CREATE INDEX "_bridal_stories_v_rels_case_studies_id_idx" ON "_bridal_stories_v_rels" USING btree ("case_studies_id");
  CREATE INDEX "_bridal_stories_v_rels_people_id_idx" ON "_bridal_stories_v_rels" USING btree ("people_id");
  CREATE INDEX "_bridal_stories_v_rels_timeline_id_idx" ON "_bridal_stories_v_rels" USING btree ("timeline_id");
  CREATE INDEX "_bridal_stories_v_rels_techniques_id_idx" ON "_bridal_stories_v_rels" USING btree ("techniques_id");
  CREATE INDEX "case_studies_rels_case_studies_id_idx" ON "case_studies_rels" USING btree ("case_studies_id");
  CREATE INDEX "case_studies_rels_people_id_idx" ON "case_studies_rels" USING btree ("people_id");
  CREATE INDEX "case_studies_rels_timeline_id_idx" ON "case_studies_rels" USING btree ("timeline_id");
  CREATE INDEX "case_studies_rels_techniques_id_idx" ON "case_studies_rels" USING btree ("techniques_id");
  CREATE INDEX "_case_studies_v_rels_case_studies_id_idx" ON "_case_studies_v_rels" USING btree ("case_studies_id");
  CREATE INDEX "_case_studies_v_rels_people_id_idx" ON "_case_studies_v_rels" USING btree ("people_id");
  CREATE INDEX "_case_studies_v_rels_timeline_id_idx" ON "_case_studies_v_rels" USING btree ("timeline_id");
  CREATE INDEX "_case_studies_v_rels_techniques_id_idx" ON "_case_studies_v_rels" USING btree ("techniques_id");
  CREATE INDEX "pages_rels_case_studies_id_idx" ON "pages_rels" USING btree ("case_studies_id");
  CREATE INDEX "pages_rels_people_id_idx" ON "pages_rels" USING btree ("people_id");
  CREATE INDEX "pages_rels_timeline_id_idx" ON "pages_rels" USING btree ("timeline_id");
  CREATE INDEX "pages_rels_techniques_id_idx" ON "pages_rels" USING btree ("techniques_id");
  CREATE INDEX "_pages_v_rels_case_studies_id_idx" ON "_pages_v_rels" USING btree ("case_studies_id");
  CREATE INDEX "_pages_v_rels_people_id_idx" ON "_pages_v_rels" USING btree ("people_id");
  CREATE INDEX "_pages_v_rels_timeline_id_idx" ON "_pages_v_rels" USING btree ("timeline_id");
  CREATE INDEX "_pages_v_rels_techniques_id_idx" ON "_pages_v_rels" USING btree ("techniques_id");
  CREATE INDEX "boutiques_rels_case_studies_id_idx" ON "boutiques_rels" USING btree ("case_studies_id");
  CREATE INDEX "boutiques_rels_timeline_id_idx" ON "boutiques_rels" USING btree ("timeline_id");
  CREATE INDEX "boutiques_rels_techniques_id_idx" ON "boutiques_rels" USING btree ("techniques_id");
  CREATE INDEX "_boutiques_v_rels_case_studies_id_idx" ON "_boutiques_v_rels" USING btree ("case_studies_id");
  CREATE INDEX "_boutiques_v_rels_timeline_id_idx" ON "_boutiques_v_rels" USING btree ("timeline_id");
  CREATE INDEX "_boutiques_v_rels_techniques_id_idx" ON "_boutiques_v_rels" USING btree ("techniques_id");
  CREATE INDEX "home_rels_case_studies_id_idx" ON "home_rels" USING btree ("case_studies_id");
  CREATE INDEX "home_rels_people_id_idx" ON "home_rels" USING btree ("people_id");
  CREATE INDEX "home_rels_timeline_id_idx" ON "home_rels" USING btree ("timeline_id");
  CREATE INDEX "home_rels_techniques_id_idx" ON "home_rels" USING btree ("techniques_id");
  CREATE INDEX "_home_v_rels_case_studies_id_idx" ON "_home_v_rels" USING btree ("case_studies_id");
  CREATE INDEX "_home_v_rels_people_id_idx" ON "_home_v_rels" USING btree ("people_id");
  CREATE INDEX "_home_v_rels_timeline_id_idx" ON "_home_v_rels" USING btree ("timeline_id");
  CREATE INDEX "_home_v_rels_techniques_id_idx" ON "_home_v_rels" USING btree ("techniques_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "pieces_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pieces_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pieces_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pieces_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pieces_v_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pieces_v_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pieces_v_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pieces_v_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "collections_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "collections_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "collections_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "collections_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_collections_v_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_collections_v_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_collections_v_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_collections_v_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "journal_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "journal_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "journal_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "journal_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_journal_v_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_journal_v_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_journal_v_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_journal_v_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "bridal_stories_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "bridal_stories_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "bridal_stories_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "bridal_stories_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_bridal_stories_v_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_bridal_stories_v_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_bridal_stories_v_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_bridal_stories_v_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "case_studies_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "case_studies_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "case_studies_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "case_studies_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_case_studies_v_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_case_studies_v_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_case_studies_v_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_case_studies_v_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "boutiques_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "boutiques_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "boutiques_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "boutiques_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_boutiques_v_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_boutiques_v_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_boutiques_v_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_boutiques_v_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "home_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "home_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "home_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "home_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_home_v_blocks_commission_selection" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_home_v_blocks_people" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_home_v_blocks_timeline" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_home_v_blocks_techniques" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "pieces_blocks_commission_selection" CASCADE;
  DROP TABLE "pieces_blocks_people" CASCADE;
  DROP TABLE "pieces_blocks_timeline" CASCADE;
  DROP TABLE "pieces_blocks_techniques" CASCADE;
  DROP TABLE "_pieces_v_blocks_commission_selection" CASCADE;
  DROP TABLE "_pieces_v_blocks_people" CASCADE;
  DROP TABLE "_pieces_v_blocks_timeline" CASCADE;
  DROP TABLE "_pieces_v_blocks_techniques" CASCADE;
  DROP TABLE "collections_blocks_commission_selection" CASCADE;
  DROP TABLE "collections_blocks_people" CASCADE;
  DROP TABLE "collections_blocks_timeline" CASCADE;
  DROP TABLE "collections_blocks_techniques" CASCADE;
  DROP TABLE "_collections_v_blocks_commission_selection" CASCADE;
  DROP TABLE "_collections_v_blocks_people" CASCADE;
  DROP TABLE "_collections_v_blocks_timeline" CASCADE;
  DROP TABLE "_collections_v_blocks_techniques" CASCADE;
  DROP TABLE "journal_blocks_commission_selection" CASCADE;
  DROP TABLE "journal_blocks_people" CASCADE;
  DROP TABLE "journal_blocks_timeline" CASCADE;
  DROP TABLE "journal_blocks_techniques" CASCADE;
  DROP TABLE "_journal_v_blocks_commission_selection" CASCADE;
  DROP TABLE "_journal_v_blocks_people" CASCADE;
  DROP TABLE "_journal_v_blocks_timeline" CASCADE;
  DROP TABLE "_journal_v_blocks_techniques" CASCADE;
  DROP TABLE "bridal_stories_blocks_commission_selection" CASCADE;
  DROP TABLE "bridal_stories_blocks_people" CASCADE;
  DROP TABLE "bridal_stories_blocks_timeline" CASCADE;
  DROP TABLE "bridal_stories_blocks_techniques" CASCADE;
  DROP TABLE "_bridal_stories_v_blocks_commission_selection" CASCADE;
  DROP TABLE "_bridal_stories_v_blocks_people" CASCADE;
  DROP TABLE "_bridal_stories_v_blocks_timeline" CASCADE;
  DROP TABLE "_bridal_stories_v_blocks_techniques" CASCADE;
  DROP TABLE "case_studies_blocks_commission_selection" CASCADE;
  DROP TABLE "case_studies_blocks_people" CASCADE;
  DROP TABLE "case_studies_blocks_timeline" CASCADE;
  DROP TABLE "case_studies_blocks_techniques" CASCADE;
  DROP TABLE "_case_studies_v_blocks_commission_selection" CASCADE;
  DROP TABLE "_case_studies_v_blocks_people" CASCADE;
  DROP TABLE "_case_studies_v_blocks_timeline" CASCADE;
  DROP TABLE "_case_studies_v_blocks_techniques" CASCADE;
  DROP TABLE "pages_blocks_commission_selection" CASCADE;
  DROP TABLE "pages_blocks_people" CASCADE;
  DROP TABLE "pages_blocks_timeline" CASCADE;
  DROP TABLE "pages_blocks_techniques" CASCADE;
  DROP TABLE "_pages_v_blocks_commission_selection" CASCADE;
  DROP TABLE "_pages_v_blocks_people" CASCADE;
  DROP TABLE "_pages_v_blocks_timeline" CASCADE;
  DROP TABLE "_pages_v_blocks_techniques" CASCADE;
  DROP TABLE "boutiques_blocks_commission_selection" CASCADE;
  DROP TABLE "boutiques_blocks_people" CASCADE;
  DROP TABLE "boutiques_blocks_timeline" CASCADE;
  DROP TABLE "boutiques_blocks_techniques" CASCADE;
  DROP TABLE "_boutiques_v_blocks_commission_selection" CASCADE;
  DROP TABLE "_boutiques_v_blocks_people" CASCADE;
  DROP TABLE "_boutiques_v_blocks_timeline" CASCADE;
  DROP TABLE "_boutiques_v_blocks_techniques" CASCADE;
  DROP TABLE "home_blocks_commission_selection" CASCADE;
  DROP TABLE "home_blocks_people" CASCADE;
  DROP TABLE "home_blocks_timeline" CASCADE;
  DROP TABLE "home_blocks_techniques" CASCADE;
  DROP TABLE "_home_v_blocks_commission_selection" CASCADE;
  DROP TABLE "_home_v_blocks_people" CASCADE;
  DROP TABLE "_home_v_blocks_timeline" CASCADE;
  DROP TABLE "_home_v_blocks_techniques" CASCADE;
  ALTER TABLE "pieces_rels" DROP CONSTRAINT "pieces_rels_case_studies_fk";
  
  ALTER TABLE "pieces_rels" DROP CONSTRAINT "pieces_rels_people_fk";
  
  ALTER TABLE "pieces_rels" DROP CONSTRAINT "pieces_rels_timeline_fk";
  
  ALTER TABLE "pieces_rels" DROP CONSTRAINT "pieces_rels_techniques_fk";
  
  ALTER TABLE "_pieces_v_rels" DROP CONSTRAINT "_pieces_v_rels_case_studies_fk";
  
  ALTER TABLE "_pieces_v_rels" DROP CONSTRAINT "_pieces_v_rels_people_fk";
  
  ALTER TABLE "_pieces_v_rels" DROP CONSTRAINT "_pieces_v_rels_timeline_fk";
  
  ALTER TABLE "_pieces_v_rels" DROP CONSTRAINT "_pieces_v_rels_techniques_fk";
  
  ALTER TABLE "collections_rels" DROP CONSTRAINT "collections_rels_case_studies_fk";
  
  ALTER TABLE "collections_rels" DROP CONSTRAINT "collections_rels_people_fk";
  
  ALTER TABLE "collections_rels" DROP CONSTRAINT "collections_rels_timeline_fk";
  
  ALTER TABLE "collections_rels" DROP CONSTRAINT "collections_rels_techniques_fk";
  
  ALTER TABLE "_collections_v_rels" DROP CONSTRAINT "_collections_v_rels_case_studies_fk";
  
  ALTER TABLE "_collections_v_rels" DROP CONSTRAINT "_collections_v_rels_people_fk";
  
  ALTER TABLE "_collections_v_rels" DROP CONSTRAINT "_collections_v_rels_timeline_fk";
  
  ALTER TABLE "_collections_v_rels" DROP CONSTRAINT "_collections_v_rels_techniques_fk";
  
  ALTER TABLE "journal_rels" DROP CONSTRAINT "journal_rels_case_studies_fk";
  
  ALTER TABLE "journal_rels" DROP CONSTRAINT "journal_rels_people_fk";
  
  ALTER TABLE "journal_rels" DROP CONSTRAINT "journal_rels_timeline_fk";
  
  ALTER TABLE "journal_rels" DROP CONSTRAINT "journal_rels_techniques_fk";
  
  ALTER TABLE "_journal_v_rels" DROP CONSTRAINT "_journal_v_rels_case_studies_fk";
  
  ALTER TABLE "_journal_v_rels" DROP CONSTRAINT "_journal_v_rels_people_fk";
  
  ALTER TABLE "_journal_v_rels" DROP CONSTRAINT "_journal_v_rels_timeline_fk";
  
  ALTER TABLE "_journal_v_rels" DROP CONSTRAINT "_journal_v_rels_techniques_fk";
  
  ALTER TABLE "bridal_stories_rels" DROP CONSTRAINT "bridal_stories_rels_case_studies_fk";
  
  ALTER TABLE "bridal_stories_rels" DROP CONSTRAINT "bridal_stories_rels_people_fk";
  
  ALTER TABLE "bridal_stories_rels" DROP CONSTRAINT "bridal_stories_rels_timeline_fk";
  
  ALTER TABLE "bridal_stories_rels" DROP CONSTRAINT "bridal_stories_rels_techniques_fk";
  
  ALTER TABLE "_bridal_stories_v_rels" DROP CONSTRAINT "_bridal_stories_v_rels_case_studies_fk";
  
  ALTER TABLE "_bridal_stories_v_rels" DROP CONSTRAINT "_bridal_stories_v_rels_people_fk";
  
  ALTER TABLE "_bridal_stories_v_rels" DROP CONSTRAINT "_bridal_stories_v_rels_timeline_fk";
  
  ALTER TABLE "_bridal_stories_v_rels" DROP CONSTRAINT "_bridal_stories_v_rels_techniques_fk";
  
  ALTER TABLE "case_studies_rels" DROP CONSTRAINT "case_studies_rels_case_studies_fk";
  
  ALTER TABLE "case_studies_rels" DROP CONSTRAINT "case_studies_rels_people_fk";
  
  ALTER TABLE "case_studies_rels" DROP CONSTRAINT "case_studies_rels_timeline_fk";
  
  ALTER TABLE "case_studies_rels" DROP CONSTRAINT "case_studies_rels_techniques_fk";
  
  ALTER TABLE "_case_studies_v_rels" DROP CONSTRAINT "_case_studies_v_rels_case_studies_fk";
  
  ALTER TABLE "_case_studies_v_rels" DROP CONSTRAINT "_case_studies_v_rels_people_fk";
  
  ALTER TABLE "_case_studies_v_rels" DROP CONSTRAINT "_case_studies_v_rels_timeline_fk";
  
  ALTER TABLE "_case_studies_v_rels" DROP CONSTRAINT "_case_studies_v_rels_techniques_fk";
  
  ALTER TABLE "pages_rels" DROP CONSTRAINT "pages_rels_case_studies_fk";
  
  ALTER TABLE "pages_rels" DROP CONSTRAINT "pages_rels_people_fk";
  
  ALTER TABLE "pages_rels" DROP CONSTRAINT "pages_rels_timeline_fk";
  
  ALTER TABLE "pages_rels" DROP CONSTRAINT "pages_rels_techniques_fk";
  
  ALTER TABLE "_pages_v_rels" DROP CONSTRAINT "_pages_v_rels_case_studies_fk";
  
  ALTER TABLE "_pages_v_rels" DROP CONSTRAINT "_pages_v_rels_people_fk";
  
  ALTER TABLE "_pages_v_rels" DROP CONSTRAINT "_pages_v_rels_timeline_fk";
  
  ALTER TABLE "_pages_v_rels" DROP CONSTRAINT "_pages_v_rels_techniques_fk";
  
  ALTER TABLE "boutiques_rels" DROP CONSTRAINT "boutiques_rels_case_studies_fk";
  
  ALTER TABLE "boutiques_rels" DROP CONSTRAINT "boutiques_rels_timeline_fk";
  
  ALTER TABLE "boutiques_rels" DROP CONSTRAINT "boutiques_rels_techniques_fk";
  
  ALTER TABLE "_boutiques_v_rels" DROP CONSTRAINT "_boutiques_v_rels_case_studies_fk";
  
  ALTER TABLE "_boutiques_v_rels" DROP CONSTRAINT "_boutiques_v_rels_timeline_fk";
  
  ALTER TABLE "_boutiques_v_rels" DROP CONSTRAINT "_boutiques_v_rels_techniques_fk";
  
  ALTER TABLE "home_rels" DROP CONSTRAINT "home_rels_case_studies_fk";
  
  ALTER TABLE "home_rels" DROP CONSTRAINT "home_rels_people_fk";
  
  ALTER TABLE "home_rels" DROP CONSTRAINT "home_rels_timeline_fk";
  
  ALTER TABLE "home_rels" DROP CONSTRAINT "home_rels_techniques_fk";
  
  ALTER TABLE "_home_v_rels" DROP CONSTRAINT "_home_v_rels_case_studies_fk";
  
  ALTER TABLE "_home_v_rels" DROP CONSTRAINT "_home_v_rels_people_fk";
  
  ALTER TABLE "_home_v_rels" DROP CONSTRAINT "_home_v_rels_timeline_fk";
  
  ALTER TABLE "_home_v_rels" DROP CONSTRAINT "_home_v_rels_techniques_fk";
  
  DROP INDEX "pieces_rels_case_studies_id_idx";
  DROP INDEX "pieces_rels_people_id_idx";
  DROP INDEX "pieces_rels_timeline_id_idx";
  DROP INDEX "pieces_rels_techniques_id_idx";
  DROP INDEX "_pieces_v_rels_case_studies_id_idx";
  DROP INDEX "_pieces_v_rels_people_id_idx";
  DROP INDEX "_pieces_v_rels_timeline_id_idx";
  DROP INDEX "_pieces_v_rels_techniques_id_idx";
  DROP INDEX "collections_rels_case_studies_id_idx";
  DROP INDEX "collections_rels_people_id_idx";
  DROP INDEX "collections_rels_timeline_id_idx";
  DROP INDEX "collections_rels_techniques_id_idx";
  DROP INDEX "_collections_v_rels_case_studies_id_idx";
  DROP INDEX "_collections_v_rels_people_id_idx";
  DROP INDEX "_collections_v_rels_timeline_id_idx";
  DROP INDEX "_collections_v_rels_techniques_id_idx";
  DROP INDEX "journal_rels_case_studies_id_idx";
  DROP INDEX "journal_rels_people_id_idx";
  DROP INDEX "journal_rels_timeline_id_idx";
  DROP INDEX "journal_rels_techniques_id_idx";
  DROP INDEX "_journal_v_rels_case_studies_id_idx";
  DROP INDEX "_journal_v_rels_people_id_idx";
  DROP INDEX "_journal_v_rels_timeline_id_idx";
  DROP INDEX "_journal_v_rels_techniques_id_idx";
  DROP INDEX "bridal_stories_rels_case_studies_id_idx";
  DROP INDEX "bridal_stories_rels_people_id_idx";
  DROP INDEX "bridal_stories_rels_timeline_id_idx";
  DROP INDEX "bridal_stories_rels_techniques_id_idx";
  DROP INDEX "_bridal_stories_v_rels_case_studies_id_idx";
  DROP INDEX "_bridal_stories_v_rels_people_id_idx";
  DROP INDEX "_bridal_stories_v_rels_timeline_id_idx";
  DROP INDEX "_bridal_stories_v_rels_techniques_id_idx";
  DROP INDEX "case_studies_rels_case_studies_id_idx";
  DROP INDEX "case_studies_rels_people_id_idx";
  DROP INDEX "case_studies_rels_timeline_id_idx";
  DROP INDEX "case_studies_rels_techniques_id_idx";
  DROP INDEX "_case_studies_v_rels_case_studies_id_idx";
  DROP INDEX "_case_studies_v_rels_people_id_idx";
  DROP INDEX "_case_studies_v_rels_timeline_id_idx";
  DROP INDEX "_case_studies_v_rels_techniques_id_idx";
  DROP INDEX "pages_rels_case_studies_id_idx";
  DROP INDEX "pages_rels_people_id_idx";
  DROP INDEX "pages_rels_timeline_id_idx";
  DROP INDEX "pages_rels_techniques_id_idx";
  DROP INDEX "_pages_v_rels_case_studies_id_idx";
  DROP INDEX "_pages_v_rels_people_id_idx";
  DROP INDEX "_pages_v_rels_timeline_id_idx";
  DROP INDEX "_pages_v_rels_techniques_id_idx";
  DROP INDEX "boutiques_rels_case_studies_id_idx";
  DROP INDEX "boutiques_rels_timeline_id_idx";
  DROP INDEX "boutiques_rels_techniques_id_idx";
  DROP INDEX "_boutiques_v_rels_case_studies_id_idx";
  DROP INDEX "_boutiques_v_rels_timeline_id_idx";
  DROP INDEX "_boutiques_v_rels_techniques_id_idx";
  DROP INDEX "home_rels_case_studies_id_idx";
  DROP INDEX "home_rels_people_id_idx";
  DROP INDEX "home_rels_timeline_id_idx";
  DROP INDEX "home_rels_techniques_id_idx";
  DROP INDEX "_home_v_rels_case_studies_id_idx";
  DROP INDEX "_home_v_rels_people_id_idx";
  DROP INDEX "_home_v_rels_timeline_id_idx";
  DROP INDEX "_home_v_rels_techniques_id_idx";
  ALTER TABLE "home" ALTER COLUMN "kicker" SET DEFAULT 'Bespoke diamond house. Kochi and Calicut. Est. 2006';
  ALTER TABLE "home" ALTER COLUMN "prompt_title" SET DEFAULT 'Touch a part of the piece.';
  ALTER TABLE "home" ALTER COLUMN "prompt_text" SET DEFAULT 'Each part of it opens a part of the house.';
  ALTER TABLE "_home_v" ALTER COLUMN "version_kicker" SET DEFAULT 'Bespoke diamond house. Kochi and Calicut. Est. 2006';
  ALTER TABLE "_home_v" ALTER COLUMN "version_prompt_title" SET DEFAULT 'Touch a part of the piece.';
  ALTER TABLE "_home_v" ALTER COLUMN "version_prompt_text" SET DEFAULT 'Each part of it opens a part of the house.';
  ALTER TABLE "pieces_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "pieces_rels" DROP COLUMN "people_id";
  ALTER TABLE "pieces_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "pieces_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "_pieces_v_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "_pieces_v_rels" DROP COLUMN "people_id";
  ALTER TABLE "_pieces_v_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "_pieces_v_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "collections_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "collections_rels" DROP COLUMN "people_id";
  ALTER TABLE "collections_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "collections_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "_collections_v_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "_collections_v_rels" DROP COLUMN "people_id";
  ALTER TABLE "_collections_v_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "_collections_v_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "journal_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "journal_rels" DROP COLUMN "people_id";
  ALTER TABLE "journal_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "journal_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "_journal_v_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "_journal_v_rels" DROP COLUMN "people_id";
  ALTER TABLE "_journal_v_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "_journal_v_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "bridal_stories_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "bridal_stories_rels" DROP COLUMN "people_id";
  ALTER TABLE "bridal_stories_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "bridal_stories_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "_bridal_stories_v_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "_bridal_stories_v_rels" DROP COLUMN "people_id";
  ALTER TABLE "_bridal_stories_v_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "_bridal_stories_v_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "case_studies_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "case_studies_rels" DROP COLUMN "people_id";
  ALTER TABLE "case_studies_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "case_studies_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "_case_studies_v_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "_case_studies_v_rels" DROP COLUMN "people_id";
  ALTER TABLE "_case_studies_v_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "_case_studies_v_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "pages_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "pages_rels" DROP COLUMN "people_id";
  ALTER TABLE "pages_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "pages_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "_pages_v_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "_pages_v_rels" DROP COLUMN "people_id";
  ALTER TABLE "_pages_v_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "_pages_v_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "boutiques_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "boutiques_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "boutiques_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "_boutiques_v_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "_boutiques_v_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "_boutiques_v_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "home_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "home_rels" DROP COLUMN "people_id";
  ALTER TABLE "home_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "home_rels" DROP COLUMN "techniques_id";
  ALTER TABLE "_home_v_rels" DROP COLUMN "case_studies_id";
  ALTER TABLE "_home_v_rels" DROP COLUMN "people_id";
  ALTER TABLE "_home_v_rels" DROP COLUMN "timeline_id";
  ALTER TABLE "_home_v_rels" DROP COLUMN "techniques_id";
  DROP TYPE "public"."enum_pieces_blocks_commission_selection_mode";
  DROP TYPE "public"."enum_pieces_blocks_commission_selection_width";
  DROP TYPE "public"."enum_pieces_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum_pieces_blocks_commission_selection_tone";
  DROP TYPE "public"."enum_pieces_blocks_people_mode";
  DROP TYPE "public"."enum_pieces_blocks_people_width";
  DROP TYPE "public"."enum_pieces_blocks_people_alignment";
  DROP TYPE "public"."enum_pieces_blocks_people_tone";
  DROP TYPE "public"."enum_pieces_blocks_timeline_mode";
  DROP TYPE "public"."enum_pieces_blocks_timeline_width";
  DROP TYPE "public"."enum_pieces_blocks_timeline_alignment";
  DROP TYPE "public"."enum_pieces_blocks_timeline_tone";
  DROP TYPE "public"."enum_pieces_blocks_techniques_mode";
  DROP TYPE "public"."enum_pieces_blocks_techniques_width";
  DROP TYPE "public"."enum_pieces_blocks_techniques_alignment";
  DROP TYPE "public"."enum_pieces_blocks_techniques_tone";
  DROP TYPE "public"."enum__pieces_v_blocks_commission_selection_mode";
  DROP TYPE "public"."enum__pieces_v_blocks_commission_selection_width";
  DROP TYPE "public"."enum__pieces_v_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum__pieces_v_blocks_commission_selection_tone";
  DROP TYPE "public"."enum__pieces_v_blocks_people_mode";
  DROP TYPE "public"."enum__pieces_v_blocks_people_width";
  DROP TYPE "public"."enum__pieces_v_blocks_people_alignment";
  DROP TYPE "public"."enum__pieces_v_blocks_people_tone";
  DROP TYPE "public"."enum__pieces_v_blocks_timeline_mode";
  DROP TYPE "public"."enum__pieces_v_blocks_timeline_width";
  DROP TYPE "public"."enum__pieces_v_blocks_timeline_alignment";
  DROP TYPE "public"."enum__pieces_v_blocks_timeline_tone";
  DROP TYPE "public"."enum__pieces_v_blocks_techniques_mode";
  DROP TYPE "public"."enum__pieces_v_blocks_techniques_width";
  DROP TYPE "public"."enum__pieces_v_blocks_techniques_alignment";
  DROP TYPE "public"."enum__pieces_v_blocks_techniques_tone";
  DROP TYPE "public"."enum_collections_blocks_commission_selection_mode";
  DROP TYPE "public"."enum_collections_blocks_commission_selection_width";
  DROP TYPE "public"."enum_collections_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum_collections_blocks_commission_selection_tone";
  DROP TYPE "public"."enum_collections_blocks_people_mode";
  DROP TYPE "public"."enum_collections_blocks_people_width";
  DROP TYPE "public"."enum_collections_blocks_people_alignment";
  DROP TYPE "public"."enum_collections_blocks_people_tone";
  DROP TYPE "public"."enum_collections_blocks_timeline_mode";
  DROP TYPE "public"."enum_collections_blocks_timeline_width";
  DROP TYPE "public"."enum_collections_blocks_timeline_alignment";
  DROP TYPE "public"."enum_collections_blocks_timeline_tone";
  DROP TYPE "public"."enum_collections_blocks_techniques_mode";
  DROP TYPE "public"."enum_collections_blocks_techniques_width";
  DROP TYPE "public"."enum_collections_blocks_techniques_alignment";
  DROP TYPE "public"."enum_collections_blocks_techniques_tone";
  DROP TYPE "public"."enum__collections_v_blocks_commission_selection_mode";
  DROP TYPE "public"."enum__collections_v_blocks_commission_selection_width";
  DROP TYPE "public"."enum__collections_v_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum__collections_v_blocks_commission_selection_tone";
  DROP TYPE "public"."enum__collections_v_blocks_people_mode";
  DROP TYPE "public"."enum__collections_v_blocks_people_width";
  DROP TYPE "public"."enum__collections_v_blocks_people_alignment";
  DROP TYPE "public"."enum__collections_v_blocks_people_tone";
  DROP TYPE "public"."enum__collections_v_blocks_timeline_mode";
  DROP TYPE "public"."enum__collections_v_blocks_timeline_width";
  DROP TYPE "public"."enum__collections_v_blocks_timeline_alignment";
  DROP TYPE "public"."enum__collections_v_blocks_timeline_tone";
  DROP TYPE "public"."enum__collections_v_blocks_techniques_mode";
  DROP TYPE "public"."enum__collections_v_blocks_techniques_width";
  DROP TYPE "public"."enum__collections_v_blocks_techniques_alignment";
  DROP TYPE "public"."enum__collections_v_blocks_techniques_tone";
  DROP TYPE "public"."enum_journal_blocks_commission_selection_mode";
  DROP TYPE "public"."enum_journal_blocks_commission_selection_width";
  DROP TYPE "public"."enum_journal_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum_journal_blocks_commission_selection_tone";
  DROP TYPE "public"."enum_journal_blocks_people_mode";
  DROP TYPE "public"."enum_journal_blocks_people_width";
  DROP TYPE "public"."enum_journal_blocks_people_alignment";
  DROP TYPE "public"."enum_journal_blocks_people_tone";
  DROP TYPE "public"."enum_journal_blocks_timeline_mode";
  DROP TYPE "public"."enum_journal_blocks_timeline_width";
  DROP TYPE "public"."enum_journal_blocks_timeline_alignment";
  DROP TYPE "public"."enum_journal_blocks_timeline_tone";
  DROP TYPE "public"."enum_journal_blocks_techniques_mode";
  DROP TYPE "public"."enum_journal_blocks_techniques_width";
  DROP TYPE "public"."enum_journal_blocks_techniques_alignment";
  DROP TYPE "public"."enum_journal_blocks_techniques_tone";
  DROP TYPE "public"."enum__journal_v_blocks_commission_selection_mode";
  DROP TYPE "public"."enum__journal_v_blocks_commission_selection_width";
  DROP TYPE "public"."enum__journal_v_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum__journal_v_blocks_commission_selection_tone";
  DROP TYPE "public"."enum__journal_v_blocks_people_mode";
  DROP TYPE "public"."enum__journal_v_blocks_people_width";
  DROP TYPE "public"."enum__journal_v_blocks_people_alignment";
  DROP TYPE "public"."enum__journal_v_blocks_people_tone";
  DROP TYPE "public"."enum__journal_v_blocks_timeline_mode";
  DROP TYPE "public"."enum__journal_v_blocks_timeline_width";
  DROP TYPE "public"."enum__journal_v_blocks_timeline_alignment";
  DROP TYPE "public"."enum__journal_v_blocks_timeline_tone";
  DROP TYPE "public"."enum__journal_v_blocks_techniques_mode";
  DROP TYPE "public"."enum__journal_v_blocks_techniques_width";
  DROP TYPE "public"."enum__journal_v_blocks_techniques_alignment";
  DROP TYPE "public"."enum__journal_v_blocks_techniques_tone";
  DROP TYPE "public"."enum_bridal_stories_blocks_commission_selection_mode";
  DROP TYPE "public"."enum_bridal_stories_blocks_commission_selection_width";
  DROP TYPE "public"."enum_bridal_stories_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum_bridal_stories_blocks_commission_selection_tone";
  DROP TYPE "public"."enum_bridal_stories_blocks_people_mode";
  DROP TYPE "public"."enum_bridal_stories_blocks_people_width";
  DROP TYPE "public"."enum_bridal_stories_blocks_people_alignment";
  DROP TYPE "public"."enum_bridal_stories_blocks_people_tone";
  DROP TYPE "public"."enum_bridal_stories_blocks_timeline_mode";
  DROP TYPE "public"."enum_bridal_stories_blocks_timeline_width";
  DROP TYPE "public"."enum_bridal_stories_blocks_timeline_alignment";
  DROP TYPE "public"."enum_bridal_stories_blocks_timeline_tone";
  DROP TYPE "public"."enum_bridal_stories_blocks_techniques_mode";
  DROP TYPE "public"."enum_bridal_stories_blocks_techniques_width";
  DROP TYPE "public"."enum_bridal_stories_blocks_techniques_alignment";
  DROP TYPE "public"."enum_bridal_stories_blocks_techniques_tone";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_commission_selection_mode";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_commission_selection_width";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_commission_selection_tone";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_people_mode";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_people_width";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_people_alignment";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_people_tone";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_timeline_mode";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_timeline_width";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_timeline_alignment";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_timeline_tone";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_techniques_mode";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_techniques_width";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_techniques_alignment";
  DROP TYPE "public"."enum__bridal_stories_v_blocks_techniques_tone";
  DROP TYPE "public"."enum_case_studies_blocks_commission_selection_mode";
  DROP TYPE "public"."enum_case_studies_blocks_commission_selection_width";
  DROP TYPE "public"."enum_case_studies_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum_case_studies_blocks_commission_selection_tone";
  DROP TYPE "public"."enum_case_studies_blocks_people_mode";
  DROP TYPE "public"."enum_case_studies_blocks_people_width";
  DROP TYPE "public"."enum_case_studies_blocks_people_alignment";
  DROP TYPE "public"."enum_case_studies_blocks_people_tone";
  DROP TYPE "public"."enum_case_studies_blocks_timeline_mode";
  DROP TYPE "public"."enum_case_studies_blocks_timeline_width";
  DROP TYPE "public"."enum_case_studies_blocks_timeline_alignment";
  DROP TYPE "public"."enum_case_studies_blocks_timeline_tone";
  DROP TYPE "public"."enum_case_studies_blocks_techniques_mode";
  DROP TYPE "public"."enum_case_studies_blocks_techniques_width";
  DROP TYPE "public"."enum_case_studies_blocks_techniques_alignment";
  DROP TYPE "public"."enum_case_studies_blocks_techniques_tone";
  DROP TYPE "public"."enum__case_studies_v_blocks_commission_selection_mode";
  DROP TYPE "public"."enum__case_studies_v_blocks_commission_selection_width";
  DROP TYPE "public"."enum__case_studies_v_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum__case_studies_v_blocks_commission_selection_tone";
  DROP TYPE "public"."enum__case_studies_v_blocks_people_mode";
  DROP TYPE "public"."enum__case_studies_v_blocks_people_width";
  DROP TYPE "public"."enum__case_studies_v_blocks_people_alignment";
  DROP TYPE "public"."enum__case_studies_v_blocks_people_tone";
  DROP TYPE "public"."enum__case_studies_v_blocks_timeline_mode";
  DROP TYPE "public"."enum__case_studies_v_blocks_timeline_width";
  DROP TYPE "public"."enum__case_studies_v_blocks_timeline_alignment";
  DROP TYPE "public"."enum__case_studies_v_blocks_timeline_tone";
  DROP TYPE "public"."enum__case_studies_v_blocks_techniques_mode";
  DROP TYPE "public"."enum__case_studies_v_blocks_techniques_width";
  DROP TYPE "public"."enum__case_studies_v_blocks_techniques_alignment";
  DROP TYPE "public"."enum__case_studies_v_blocks_techniques_tone";
  DROP TYPE "public"."enum_pages_blocks_commission_selection_mode";
  DROP TYPE "public"."enum_pages_blocks_commission_selection_width";
  DROP TYPE "public"."enum_pages_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum_pages_blocks_commission_selection_tone";
  DROP TYPE "public"."enum_pages_blocks_people_mode";
  DROP TYPE "public"."enum_pages_blocks_people_width";
  DROP TYPE "public"."enum_pages_blocks_people_alignment";
  DROP TYPE "public"."enum_pages_blocks_people_tone";
  DROP TYPE "public"."enum_pages_blocks_timeline_mode";
  DROP TYPE "public"."enum_pages_blocks_timeline_width";
  DROP TYPE "public"."enum_pages_blocks_timeline_alignment";
  DROP TYPE "public"."enum_pages_blocks_timeline_tone";
  DROP TYPE "public"."enum_pages_blocks_techniques_mode";
  DROP TYPE "public"."enum_pages_blocks_techniques_width";
  DROP TYPE "public"."enum_pages_blocks_techniques_alignment";
  DROP TYPE "public"."enum_pages_blocks_techniques_tone";
  DROP TYPE "public"."enum__pages_v_blocks_commission_selection_mode";
  DROP TYPE "public"."enum__pages_v_blocks_commission_selection_width";
  DROP TYPE "public"."enum__pages_v_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum__pages_v_blocks_commission_selection_tone";
  DROP TYPE "public"."enum__pages_v_blocks_people_mode";
  DROP TYPE "public"."enum__pages_v_blocks_people_width";
  DROP TYPE "public"."enum__pages_v_blocks_people_alignment";
  DROP TYPE "public"."enum__pages_v_blocks_people_tone";
  DROP TYPE "public"."enum__pages_v_blocks_timeline_mode";
  DROP TYPE "public"."enum__pages_v_blocks_timeline_width";
  DROP TYPE "public"."enum__pages_v_blocks_timeline_alignment";
  DROP TYPE "public"."enum__pages_v_blocks_timeline_tone";
  DROP TYPE "public"."enum__pages_v_blocks_techniques_mode";
  DROP TYPE "public"."enum__pages_v_blocks_techniques_width";
  DROP TYPE "public"."enum__pages_v_blocks_techniques_alignment";
  DROP TYPE "public"."enum__pages_v_blocks_techniques_tone";
  DROP TYPE "public"."enum_boutiques_blocks_commission_selection_mode";
  DROP TYPE "public"."enum_boutiques_blocks_commission_selection_width";
  DROP TYPE "public"."enum_boutiques_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum_boutiques_blocks_commission_selection_tone";
  DROP TYPE "public"."enum_boutiques_blocks_people_mode";
  DROP TYPE "public"."enum_boutiques_blocks_people_width";
  DROP TYPE "public"."enum_boutiques_blocks_people_alignment";
  DROP TYPE "public"."enum_boutiques_blocks_people_tone";
  DROP TYPE "public"."enum_boutiques_blocks_timeline_mode";
  DROP TYPE "public"."enum_boutiques_blocks_timeline_width";
  DROP TYPE "public"."enum_boutiques_blocks_timeline_alignment";
  DROP TYPE "public"."enum_boutiques_blocks_timeline_tone";
  DROP TYPE "public"."enum_boutiques_blocks_techniques_mode";
  DROP TYPE "public"."enum_boutiques_blocks_techniques_width";
  DROP TYPE "public"."enum_boutiques_blocks_techniques_alignment";
  DROP TYPE "public"."enum_boutiques_blocks_techniques_tone";
  DROP TYPE "public"."enum__boutiques_v_blocks_commission_selection_mode";
  DROP TYPE "public"."enum__boutiques_v_blocks_commission_selection_width";
  DROP TYPE "public"."enum__boutiques_v_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum__boutiques_v_blocks_commission_selection_tone";
  DROP TYPE "public"."enum__boutiques_v_blocks_people_mode";
  DROP TYPE "public"."enum__boutiques_v_blocks_people_width";
  DROP TYPE "public"."enum__boutiques_v_blocks_people_alignment";
  DROP TYPE "public"."enum__boutiques_v_blocks_people_tone";
  DROP TYPE "public"."enum__boutiques_v_blocks_timeline_mode";
  DROP TYPE "public"."enum__boutiques_v_blocks_timeline_width";
  DROP TYPE "public"."enum__boutiques_v_blocks_timeline_alignment";
  DROP TYPE "public"."enum__boutiques_v_blocks_timeline_tone";
  DROP TYPE "public"."enum__boutiques_v_blocks_techniques_mode";
  DROP TYPE "public"."enum__boutiques_v_blocks_techniques_width";
  DROP TYPE "public"."enum__boutiques_v_blocks_techniques_alignment";
  DROP TYPE "public"."enum__boutiques_v_blocks_techniques_tone";
  DROP TYPE "public"."enum_home_blocks_commission_selection_mode";
  DROP TYPE "public"."enum_home_blocks_commission_selection_width";
  DROP TYPE "public"."enum_home_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum_home_blocks_commission_selection_tone";
  DROP TYPE "public"."enum_home_blocks_people_mode";
  DROP TYPE "public"."enum_home_blocks_people_width";
  DROP TYPE "public"."enum_home_blocks_people_alignment";
  DROP TYPE "public"."enum_home_blocks_people_tone";
  DROP TYPE "public"."enum_home_blocks_timeline_mode";
  DROP TYPE "public"."enum_home_blocks_timeline_width";
  DROP TYPE "public"."enum_home_blocks_timeline_alignment";
  DROP TYPE "public"."enum_home_blocks_timeline_tone";
  DROP TYPE "public"."enum_home_blocks_techniques_mode";
  DROP TYPE "public"."enum_home_blocks_techniques_width";
  DROP TYPE "public"."enum_home_blocks_techniques_alignment";
  DROP TYPE "public"."enum_home_blocks_techniques_tone";
  DROP TYPE "public"."enum__home_v_blocks_commission_selection_mode";
  DROP TYPE "public"."enum__home_v_blocks_commission_selection_width";
  DROP TYPE "public"."enum__home_v_blocks_commission_selection_alignment";
  DROP TYPE "public"."enum__home_v_blocks_commission_selection_tone";
  DROP TYPE "public"."enum__home_v_blocks_people_mode";
  DROP TYPE "public"."enum__home_v_blocks_people_width";
  DROP TYPE "public"."enum__home_v_blocks_people_alignment";
  DROP TYPE "public"."enum__home_v_blocks_people_tone";
  DROP TYPE "public"."enum__home_v_blocks_timeline_mode";
  DROP TYPE "public"."enum__home_v_blocks_timeline_width";
  DROP TYPE "public"."enum__home_v_blocks_timeline_alignment";
  DROP TYPE "public"."enum__home_v_blocks_timeline_tone";
  DROP TYPE "public"."enum__home_v_blocks_techniques_mode";
  DROP TYPE "public"."enum__home_v_blocks_techniques_width";
  DROP TYPE "public"."enum__home_v_blocks_techniques_alignment";
  DROP TYPE "public"."enum__home_v_blocks_techniques_tone";`)
}
