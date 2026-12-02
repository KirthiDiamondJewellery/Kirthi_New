import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "verification" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"checked_at" timestamp(3) with time zone,
  	"passed" numeric,
  	"failed" numeric,
  	"waiting" numeric,
  	"report_url" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "enquiries" ADD COLUMN "sender" varchar;
  CREATE INDEX "enquiries_sender_idx" ON "enquiries" USING btree ("sender");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "verification" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "verification" CASCADE;
  DROP INDEX "enquiries_sender_idx";
  ALTER TABLE "enquiries" DROP COLUMN "sender";`)
}
