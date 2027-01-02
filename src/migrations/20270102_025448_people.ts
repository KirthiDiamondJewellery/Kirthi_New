import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_site_settings_second_step" AS ENUM('nobody', 'owner', 'everybody');
  ALTER TYPE "public"."enum_enquiries_mail" ADD VALUE 'marked';
  CREATE TABLE "second_steps" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"account" numeric NOT NULL,
  	"sealed" varchar NOT NULL,
  	"last" numeric NOT NULL,
  	"spares" jsonb NOT NULL,
  	"wrong" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "enquiries" ADD COLUMN "right_name" varchar;
  ALTER TABLE "enquiries" ADD COLUMN "right_phone" varchar;
  ALTER TABLE "enquiries" ADD COLUMN "do_not_use" boolean;
  ALTER TABLE "enquiries" ADD COLUMN "goes_on" timestamp(3) with time zone;
  ALTER TABLE "enquiries" ADD COLUMN "marked_on" timestamp(3) with time zone;
  ALTER TABLE "users" ADD COLUMN "used_passes" jsonb;
  ALTER TABLE "audit_log" ADD COLUMN "once" varchar;
  ALTER TABLE "site_settings" ADD COLUMN "second_step" "enum_site_settings_second_step" DEFAULT 'nobody' NOT NULL;
  ALTER TABLE "site_settings" ADD COLUMN "record_months" numeric;
  CREATE UNIQUE INDEX "second_steps_account_idx" ON "second_steps" USING btree ("account");
  CREATE INDEX "second_steps_updated_at_idx" ON "second_steps" USING btree ("updated_at");
  CREATE INDEX "second_steps_created_at_idx" ON "second_steps" USING btree ("created_at");
  CREATE INDEX "enquiries_do_not_use_idx" ON "enquiries" USING btree ("do_not_use");
  CREATE UNIQUE INDEX "audit_log_once_idx" ON "audit_log" USING btree ("once");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "second_steps" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "second_steps" CASCADE;
  ALTER TABLE "enquiries" ALTER COLUMN "mail" SET DATA TYPE text;
  UPDATE "enquiries" SET "mail" = 'off' WHERE "mail" = 'marked';
  DROP TYPE "public"."enum_enquiries_mail";
  CREATE TYPE "public"."enum_enquiries_mail" AS ENUM('waiting', 'sent', 'failed', 'many', 'doubtful', 'off', 'given-up');
  ALTER TABLE "enquiries" ALTER COLUMN "mail" SET DATA TYPE "public"."enum_enquiries_mail" USING "mail"::"public"."enum_enquiries_mail";
  DROP INDEX "enquiries_do_not_use_idx";
  DROP INDEX "audit_log_once_idx";
  ALTER TABLE "enquiries" DROP COLUMN "right_name";
  ALTER TABLE "enquiries" DROP COLUMN "right_phone";
  ALTER TABLE "enquiries" DROP COLUMN "do_not_use";
  ALTER TABLE "enquiries" DROP COLUMN "goes_on";
  ALTER TABLE "enquiries" DROP COLUMN "marked_on";
  ALTER TABLE "users" DROP COLUMN "used_passes";
  ALTER TABLE "audit_log" DROP COLUMN "once";
  ALTER TABLE "site_settings" DROP COLUMN "second_step";
  ALTER TABLE "site_settings" DROP COLUMN "record_months";
  DROP TYPE "public"."enum_site_settings_second_step";`)
}
