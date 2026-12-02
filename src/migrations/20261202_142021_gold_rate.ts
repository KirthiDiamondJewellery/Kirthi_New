import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_pieces_gold_purity" AS ENUM('18kt', '22kt', '24kt');
  CREATE TYPE "public"."enum__pieces_v_version_gold_purity" AS ENUM('18kt', '22kt', '24kt');
  CREATE TABLE "gold_rate" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"rate22" numeric,
  	"rate18" numeric,
  	"rate24" numeric,
  	"rate_date" timestamp(3) with time zone,
  	"session" varchar,
  	"read_at" timestamp(3) with time zone,
  	"automatic" boolean DEFAULT true,
  	"own18" boolean,
  	"held_rate22" numeric,
  	"held_reason" varchar,
  	"apply_held" boolean,
  	"problem" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "pieces" ALTER COLUMN "selling_mode" SET DATA TYPE text;
  ALTER TABLE "pieces" ALTER COLUMN "selling_mode" SET DEFAULT 'buy'::text;
  DROP TYPE "public"."enum_pieces_selling_mode";
  CREATE TYPE "public"."enum_pieces_selling_mode" AS ENUM('buy', 'enquire');
  ALTER TABLE "pieces" ALTER COLUMN "selling_mode" SET DEFAULT 'buy'::"public"."enum_pieces_selling_mode";
  ALTER TABLE "pieces" ALTER COLUMN "selling_mode" SET DATA TYPE "public"."enum_pieces_selling_mode" USING "selling_mode"::"public"."enum_pieces_selling_mode";
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_selling_mode" SET DATA TYPE text;
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_selling_mode" SET DEFAULT 'buy'::text;
  DROP TYPE "public"."enum__pieces_v_version_selling_mode";
  CREATE TYPE "public"."enum__pieces_v_version_selling_mode" AS ENUM('buy', 'enquire');
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_selling_mode" SET DEFAULT 'buy'::"public"."enum__pieces_v_version_selling_mode";
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_selling_mode" SET DATA TYPE "public"."enum__pieces_v_version_selling_mode" USING "version_selling_mode"::"public"."enum__pieces_v_version_selling_mode";
  ALTER TABLE "site_settings" ALTER COLUMN "email" SET DEFAULT 'info@kirthidiamonds.com';
  ALTER TABLE "pieces" ADD COLUMN "gold_weight" numeric;
  ALTER TABLE "pieces" ADD COLUMN "gold_purity" "enum_pieces_gold_purity" DEFAULT '18kt';
  ALTER TABLE "pieces" ADD COLUMN "diamond_value" numeric;
  ALTER TABLE "pieces" ADD COLUMN "coloured_stone_value" numeric;
  ALTER TABLE "pieces" ADD COLUMN "labour" numeric;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_gold_weight" numeric;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_gold_purity" "enum__pieces_v_version_gold_purity" DEFAULT '18kt';
  ALTER TABLE "_pieces_v" ADD COLUMN "version_diamond_value" numeric;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_coloured_stone_value" numeric;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_labour" numeric;
  ALTER TABLE "facts" ADD COLUMN "gst_percent" numeric DEFAULT 3;
  ALTER TABLE "facts" ADD COLUMN "id_threshold" numeric DEFAULT 200000;
  ALTER TABLE "facts" ADD COLUMN "history" varchar DEFAULT 'Dealing in diamonds since 1975, first as diamond cutters, with 20 years in jewellery.';
  ALTER TABLE "facts" ADD COLUMN "order_terms" varchar DEFAULT 'Prices include GST. Delivery is by insured courier, signed for, at no extra charge. Made-to-order pieces are not refundable. Ready pieces may be returned within 7 days, unworn and with their certificate.';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "gold_rate" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "gold_rate" CASCADE;
  ALTER TABLE "pieces" ALTER COLUMN "selling_mode" SET DATA TYPE text;
  ALTER TABLE "pieces" ALTER COLUMN "selling_mode" SET DEFAULT 'enquire'::text;
  DROP TYPE "public"."enum_pieces_selling_mode";
  CREATE TYPE "public"."enum_pieces_selling_mode" AS ENUM('enquire', 'buy');
  ALTER TABLE "pieces" ALTER COLUMN "selling_mode" SET DEFAULT 'enquire'::"public"."enum_pieces_selling_mode";
  ALTER TABLE "pieces" ALTER COLUMN "selling_mode" SET DATA TYPE "public"."enum_pieces_selling_mode" USING "selling_mode"::"public"."enum_pieces_selling_mode";
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_selling_mode" SET DATA TYPE text;
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_selling_mode" SET DEFAULT 'enquire'::text;
  DROP TYPE "public"."enum__pieces_v_version_selling_mode";
  CREATE TYPE "public"."enum__pieces_v_version_selling_mode" AS ENUM('enquire', 'buy');
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_selling_mode" SET DEFAULT 'enquire'::"public"."enum__pieces_v_version_selling_mode";
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_selling_mode" SET DATA TYPE "public"."enum__pieces_v_version_selling_mode" USING "version_selling_mode"::"public"."enum__pieces_v_version_selling_mode";
  ALTER TABLE "site_settings" ALTER COLUMN "email" DROP DEFAULT;
  ALTER TABLE "pieces" DROP COLUMN "gold_weight";
  ALTER TABLE "pieces" DROP COLUMN "gold_purity";
  ALTER TABLE "pieces" DROP COLUMN "diamond_value";
  ALTER TABLE "pieces" DROP COLUMN "coloured_stone_value";
  ALTER TABLE "pieces" DROP COLUMN "labour";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_gold_weight";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_gold_purity";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_diamond_value";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_coloured_stone_value";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_labour";
  ALTER TABLE "facts" DROP COLUMN "gst_percent";
  ALTER TABLE "facts" DROP COLUMN "id_threshold";
  ALTER TABLE "facts" DROP COLUMN "history";
  ALTER TABLE "facts" DROP COLUMN "order_terms";
  DROP TYPE "public"."enum_pieces_gold_purity";
  DROP TYPE "public"."enum__pieces_v_version_gold_purity";`)
}
