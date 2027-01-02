import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "boutiques" ADD COLUMN "map_embed" varchar;
  ALTER TABLE "_boutiques_v" ADD COLUMN "version_map_embed" varchar;
  ALTER TABLE "media" ADD COLUMN "film_link" varchar;
  ALTER TABLE "media" ADD COLUMN "captions_there" boolean DEFAULT false;
  ALTER TABLE "media" ADD COLUMN "nobody_speaks" boolean DEFAULT false;
  ALTER TABLE "media" ADD COLUMN "silent" boolean DEFAULT false;
  ALTER TABLE "documents" ADD COLUMN "visitors_may_open" boolean DEFAULT false;
  ALTER TABLE "pieces_spin" DROP COLUMN "caption";
  ALTER TABLE "pieces_spin" DROP COLUMN "credit";
  ALTER TABLE "_pieces_v_version_spin" DROP COLUMN "caption";
  ALTER TABLE "_pieces_v_version_spin" DROP COLUMN "credit";
  ALTER TABLE "pages" DROP COLUMN "main_film_stream_url";
  ALTER TABLE "_pages_v" DROP COLUMN "version_main_film_stream_url";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "pieces_spin" ADD COLUMN "caption" varchar;
  ALTER TABLE "pieces_spin" ADD COLUMN "credit" varchar;
  ALTER TABLE "_pieces_v_version_spin" ADD COLUMN "caption" varchar;
  ALTER TABLE "_pieces_v_version_spin" ADD COLUMN "credit" varchar;
  ALTER TABLE "pages" ADD COLUMN "main_film_stream_url" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_main_film_stream_url" varchar;
  ALTER TABLE "boutiques" DROP COLUMN "map_embed";
  ALTER TABLE "_boutiques_v" DROP COLUMN "version_map_embed";
  ALTER TABLE "media" DROP COLUMN "film_link";
  ALTER TABLE "media" DROP COLUMN "captions_there";
  ALTER TABLE "media" DROP COLUMN "nobody_speaks";
  ALTER TABLE "media" DROP COLUMN "silent";
  ALTER TABLE "documents" DROP COLUMN "visitors_may_open";`)
}
