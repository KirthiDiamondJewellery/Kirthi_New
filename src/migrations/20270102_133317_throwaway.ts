import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "site_settings_texts" CASCADE;
  ALTER TABLE "navigation" ADD COLUMN "not_here_title" varchar DEFAULT 'This page is not here.';
  ALTER TABLE "navigation" ADD COLUMN "not_here_text" varchar DEFAULT 'The address may have changed, or the page may have been removed.';
  ALTER TABLE "navigation" ADD COLUMN "taken_down_title" varchar DEFAULT 'This page has been taken down.';
  ALTER TABLE "navigation" ADD COLUMN "taken_down_text" varchar DEFAULT 'It was removed on purpose and has not moved to another address.';
  ALTER TABLE "navigation" ADD COLUMN "on_the_way_soon" varchar DEFAULT 'One moment.';
  ALTER TABLE "navigation" ADD COLUMN "on_the_way_late" varchar DEFAULT 'This is taking longer than it should.';
  ALTER TABLE "navigation" ADD COLUMN "on_the_way_open" varchar DEFAULT 'Open the page';
  ALTER TABLE "faqs" DROP COLUMN "last_reviewed";
  ALTER TABLE "_faqs_v" DROP COLUMN "version_last_reviewed";
  ALTER TABLE "site_settings" DROP COLUMN "default_title";
  ALTER TABLE "site_settings" DROP COLUMN "analytics_id";
  ALTER TABLE "facts" DROP COLUMN "exchange_policy_name";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "site_settings_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  ALTER TABLE "faqs" ADD COLUMN "last_reviewed" timestamp(3) with time zone;
  ALTER TABLE "_faqs_v" ADD COLUMN "version_last_reviewed" timestamp(3) with time zone;
  ALTER TABLE "site_settings" ADD COLUMN "default_title" varchar DEFAULT 'Kirthi Diamond Jewellery';
  ALTER TABLE "site_settings" ADD COLUMN "analytics_id" varchar;
  ALTER TABLE "facts" ADD COLUMN "exchange_policy_name" varchar;
  ALTER TABLE "site_settings_texts" ADD CONSTRAINT "site_settings_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "site_settings_texts_order_parent" ON "site_settings_texts" USING btree ("order","parent_id");
  ALTER TABLE "navigation" DROP COLUMN "not_here_title";
  ALTER TABLE "navigation" DROP COLUMN "not_here_text";
  ALTER TABLE "navigation" DROP COLUMN "taken_down_title";
  ALTER TABLE "navigation" DROP COLUMN "taken_down_text";
  ALTER TABLE "navigation" DROP COLUMN "on_the_way_soon";
  ALTER TABLE "navigation" DROP COLUMN "on_the_way_late";
  ALTER TABLE "navigation" DROP COLUMN "on_the_way_open";`)
}
