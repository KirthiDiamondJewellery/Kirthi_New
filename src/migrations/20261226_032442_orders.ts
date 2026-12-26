import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  // By hand, down to the next remark. From now on the orders say whether a piece is sold. A piece that says so itself must never quietly
  // become one for sale, so a person decides. Only what a person can still change is asked: the piece, and the newest version of it.
  const { rows } = await db.execute<{ name: string }>(sql`
    SELECT DISTINCT coalesce(p."name", 'number ' || p."id") || CASE WHEN p."deleted_at" IS NULL THEN '' ELSE ' (in the trash)' END AS "name"
    FROM "pieces" p LEFT JOIN "_pieces_v" v ON v."parent_id" = p."id" AND v."latest"
    WHERE 'sold' IN (p."availability"::text, v."version_availability"::text) ORDER BY 1`)
  if (rows.length) throw new Error(`These pieces are marked as sold: ${rows.map((r) => r.name).join(', ')}. Set them to Available, run this again, and press “Sold in the boutique” afterwards.`)
  // Older versions cannot be changed by anybody. There the word goes, and whoever brings one back chooses again.
  await db.execute(sql`UPDATE "_pieces_v" SET "version_availability" = NULL WHERE "version_availability"::text = 'sold'`)
  // Made by Payload, but for two lines that carry over what is there; each has its remark.
  await db.execute(sql`
   CREATE TYPE "public"."enum_pieces_stones_origin" AS ENUM('natural', 'laboratory-grown');
  CREATE TYPE "public"."enum_pieces_hallmark_exempt" AS ENUM('under-2-grams', 'kundan-polki-jadau');
  CREATE TYPE "public"."enum__pieces_v_version_stones_origin" AS ENUM('natural', 'laboratory-grown');
  CREATE TYPE "public"."enum__pieces_v_version_hallmark_exempt" AS ENUM('under-2-grams', 'kundan-polki-jadau');
  CREATE TYPE "public"."enum_orders_mode" AS ENUM('test', 'live');
  CREATE TYPE "public"."enum_orders_state" AS ENUM('awaiting', 'expired', 'cancelled', 'paid', 'making', 'sent', 'delivered', 'returned', 'held', 'sold', 'released');
  CREATE TYPE "public"."enum_orders_delivery" AS ENUM('courier', 'collect');
  CREATE TYPE "public"."enum_orders_state_code" AS ENUM('01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '26', '27', '29', '30', '31', '32', '33', '34', '35', '36', '37', '38');
  CREATE TYPE "public"."enum_orders_pan_proof" AS ENUM('pan', 'form97', 'abroad');
  CREATE TYPE "public"."enum_orders_attempt" AS ENUM('failed', 'pending', 'taken', 'wrong', 'unknown');
  CREATE TYPE "public"."enum_orders_settled_by" AS ENUM('message', 'return', 'look', 'timer', 'staff');
  CREATE TYPE "public"."enum_orders_return_why" AS ENUM('mind', 'fault', 'different', 'late', 'lost');
  CREATE TYPE "public"."enum_orders_return_wish" AS ENUM('repair', 'replace', 'money');
  CREATE TYPE "public"."enum_orders_dispute" AS ENUM('open', 'lost', 'over');
  CREATE TYPE "public"."enum_order_events_kind" AS ENUM('step', 'message', 'mail', 'alarm', 'shown', 'note');
  CREATE TYPE "public"."enum_order_events_to" AS ENUM('buyer', 'house');
  CREATE TYPE "public"."enum_complaints_via" AS ENUM('site', 'phone', 'boutique', 'email');
  CREATE TYPE "public"."enum_complaints_copy_sent_by" AS ENUM('email', 'whatsapp', 'post', 'hand');
  CREATE TYPE "public"."enum_complaints_state" AS ENUM('new', 'in-hand', 'settled');
  CREATE TYPE "public"."enum_selling_business_form" AS ENUM('proprietorship', 'partnership', 'llp', 'company');
  CREATE TYPE "public"."enum__selling_v_version_business_form" AS ENUM('proprietorship', 'partnership', 'llp', 'company');
  ALTER TYPE "public"."enum_pieces_gold_purity" ADD VALUE '9kt' BEFORE '18kt';
  ALTER TYPE "public"."enum_pieces_gold_purity" ADD VALUE '14kt' BEFORE '18kt';
  ALTER TYPE "public"."enum_pieces_gold_purity" ADD VALUE '20kt' BEFORE '22kt';
  ALTER TYPE "public"."enum_pieces_gold_purity" ADD VALUE '23kt' BEFORE '24kt';
  ALTER TYPE "public"."enum_pieces_gold_purity" ADD VALUE 'none';
  ALTER TYPE "public"."enum__pieces_v_version_gold_purity" ADD VALUE '9kt' BEFORE '18kt';
  ALTER TYPE "public"."enum__pieces_v_version_gold_purity" ADD VALUE '14kt' BEFORE '18kt';
  ALTER TYPE "public"."enum__pieces_v_version_gold_purity" ADD VALUE '20kt' BEFORE '22kt';
  ALTER TYPE "public"."enum__pieces_v_version_gold_purity" ADD VALUE '23kt' BEFORE '24kt';
  ALTER TYPE "public"."enum__pieces_v_version_gold_purity" ADD VALUE 'none';
  CREATE TABLE "orders" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"mode" "enum_orders_mode" NOT NULL,
  	"state" "enum_orders_state" NOT NULL,
  	"reference" varchar NOT NULL,
  	"number" varchar,
  	"token" varchar NOT NULL,
  	"sender" varchar,
  	"came_from_id" integer,
  	"piece_id" integer,
  	"made_to_order" boolean DEFAULT false,
  	"holds_piece" varchar,
  	"hold_until" timestamp(3) with time zone,
  	"pay_by" timestamp(3) with time zone,
  	"more_time" numeric DEFAULT 0,
  	"piece_copy" jsonb,
  	"price_copy" jsonb,
  	"amount" numeric,
  	"needs_pan" boolean,
  	"huid" varchar,
  	"buyer_name" varchar,
  	"buyer_email" varchar,
  	"buyer_phone" varchar,
  	"phone_clean" varchar,
  	"reach" varchar,
  	"delivery" "enum_orders_delivery",
  	"collect_at_id" integer,
  	"other_collects" varchar,
  	"address_line" varchar,
  	"locality" varchar,
  	"landmark" varchar,
  	"pin" varchar,
  	"town" varchar,
  	"state_code" "enum_orders_state_code",
  	"own_address" varchar,
  	"recipient_name" varchar,
  	"recipient_phone" varchar,
  	"wishes" varchar,
  	"terms" jsonb,
  	"pan_sealed" varchar,
  	"dob_sealed" varchar,
  	"pan_tail" varchar,
  	"pan_name" varchar,
  	"pan_proof" "enum_orders_pan_proof",
  	"pan_proof_at" timestamp(3) with time zone,
  	"pan_wanted" boolean,
  	"link_id" varchar,
  	"link_url" varchar,
  	"rzp_order_id" varchar,
  	"by_transfer" boolean,
  	"payment_id" varchar,
  	"payment_method" varchar,
  	"paid_amount" numeric,
  	"attempt" "enum_orders_attempt",
  	"paid_late" boolean,
  	"asked_at" timestamp(3) with time zone,
  	"next_ask_at" timestamp(3) with time zone,
  	"settled_by" "enum_orders_settled_by",
  	"handler_id" integer,
  	"handler_at_id" integer,
  	"promised_first" timestamp(3) with time zone,
  	"promised_by" timestamp(3) with time zone,
  	"agreed" varchar,
  	"work_told_at" timestamp(3) with time zone,
  	"packing_at" timestamp(3) with time zone,
  	"piece_here_at" timestamp(3) with time zone,
  	"bill_number" varchar,
  	"bill_date" timestamp(3) with time zone,
  	"courier" varchar,
  	"tracking" varchar,
  	"proof_at" timestamp(3) with time zone,
  	"repair_since" timestamp(3) with time zone,
  	"return_asked_at" timestamp(3) with time zone,
  	"return_why" "enum_orders_return_why",
  	"return_wish" "enum_orders_return_wish",
  	"refund_due" numeric,
  	"refund_by" timestamp(3) with time zone,
  	"refund_seen" numeric DEFAULT 0,
  	"refunded" numeric DEFAULT 0,
  	"refund_ok" numeric DEFAULT 0,
  	"refund_started_at" timestamp(3) with time zone,
  	"refunded_at" timestamp(3) with time zone,
  	"refund_paper" varchar,
  	"money_looked_at" timestamp(3) with time zone,
  	"dispute" "enum_orders_dispute",
  	"dispute_by" timestamp(3) with time zone,
  	"placed_at" timestamp(3) with time zone,
  	"paid_at" timestamp(3) with time zone,
  	"known_at" timestamp(3) with time zone,
  	"work_begun_at" timestamp(3) with time zone,
  	"sent_at" timestamp(3) with time zone,
  	"delivered_at" timestamp(3) with time zone,
  	"closed_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	CONSTRAINT "orders_live_holds_piece" CHECK (case when "orders"."made_to_order" is true then "orders"."holds_piece" is null
        else ("orders"."state" in ('awaiting','paid','sent','delivered','held','sold') and "orders"."holds_piece" is not null)
          or ("orders"."state" in ('expired','released') and "orders"."holds_piece" is null)
          or "orders"."state" in ('cancelled','returned') end
        and coalesce("orders"."holds_piece" = case "orders"."mode" when 'test' then 'test-' else '' end || "orders"."piece_id"::text, true)),
  	CONSTRAINT "orders_money_has_payment" CHECK ("orders"."state" not in ('paid','making','sent','delivered','returned')
        or (trim("orders"."payment_id") <> '' and "orders"."paid_at" is not null and trim("orders"."number") <> '' and "orders"."amount" > 0 and "orders"."paid_amount" = "orders"."amount") is true),
  	CONSTRAINT "orders_test_stays_test" CHECK (("orders"."mode" = 'test' and coalesce("orders"."holds_piece", 'test-') like 'test-%' and coalesce("orders"."number", 'TEST') like 'TEST%')
        or ("orders"."mode" = 'live' and coalesce("orders"."holds_piece", '') not like 'test-%' and coalesce("orders"."number", '') not like 'TEST%'))
  );
  
  CREATE TABLE "order_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order_id" integer,
  	"complaint_id" integer,
  	"at" timestamp(3) with time zone NOT NULL,
  	"kind" "enum_order_events_kind" NOT NULL,
  	"what" varchar NOT NULL,
  	"text" varchar,
  	"by_id" integer,
  	"by_whom" varchar,
  	"ids" jsonb,
  	"key" varchar,
  	"to" "enum_order_events_to",
  	"tries" numeric DEFAULT 0,
  	"due_at" timestamp(3) with time zone,
  	"done_at" timestamp(3) with time zone,
  	"problem" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "complaints" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"number" varchar,
  	"received_at" timestamp(3) with time zone,
  	"settle_by" timestamp(3) with time zone,
  	"name" varchar NOT NULL,
  	"phone" varchar,
  	"email" varchar,
  	"order_number" varchar,
  	"order_id" integer,
  	"via" "enum_complaints_via" DEFAULT 'phone',
  	"text" varchar NOT NULL,
  	"copy_sent_at" timestamp(3) with time zone,
  	"copy_sent_by" "enum_complaints_copy_sent_by",
  	"answer" varchar,
  	"state" "enum_complaints_state" DEFAULT 'new' NOT NULL,
  	"settled_at" timestamp(3) with time zone,
  	"sender" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "selling" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"on" boolean DEFAULT false,
  	"legal_name" varchar,
  	"business_form" "enum_selling_business_form",
  	"company_number" varchar,
  	"head_office" varchar,
  	"gstin" varchar,
  	"bis_number" varchar,
  	"customer_email" varchar,
  	"mobile" varchar,
  	"landline" varchar,
  	"helpline_since" timestamp(3) with time zone,
  	"returns_page_id" integer,
  	"delivery_page_id" integer,
  	"payment_page_id" integer,
  	"privacy_page_id" integer,
  	"terms_page_id" integer,
  	"access_page_id" integer,
  	"pay_minutes" numeric DEFAULT 30 NOT NULL,
  	"client_hours" numeric DEFAULT 72 NOT NULL,
  	"max_online" numeric DEFAULT 500000 NOT NULL,
  	"upi_limit" numeric DEFAULT 100000 NOT NULL,
  	"payment_note" varchar,
  	"bank_details" varchar,
  	"refund_days" numeric DEFAULT 10 NOT NULL,
  	"delivery_days" numeric DEFAULT 14 NOT NULL,
  	"courier_name" varchar,
  	"courier_contract" varchar,
  	"courier_limit" numeric,
  	"courier_insurer" varchar,
  	"courier_missing" numeric DEFAULT 7 NOT NULL,
  	"courier_claim" numeric DEFAULT 18 NOT NULL,
  	"check_from" timestamp(3) with time zone,
  	"check_to" timestamp(3) with time zone,
  	"checked_by" varchar,
  	"check_fixed" timestamp(3) with time zone,
  	"signed_on" timestamp(3) with time zone,
  	"signed_by" varchar,
  	"keep_unpaid_days" numeric DEFAULT 7 NOT NULL,
  	"keep_pan_days" numeric DEFAULT 30 NOT NULL,
  	"enquiry_months" numeric DEFAULT 13 NOT NULL,
  	"mail_proven_at" timestamp(3) with time zone,
  	"mail_proven_for" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "selling_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "_selling_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_on" boolean DEFAULT false,
  	"version_legal_name" varchar,
  	"version_business_form" "enum__selling_v_version_business_form",
  	"version_company_number" varchar,
  	"version_head_office" varchar,
  	"version_gstin" varchar,
  	"version_bis_number" varchar,
  	"version_customer_email" varchar,
  	"version_mobile" varchar,
  	"version_landline" varchar,
  	"version_helpline_since" timestamp(3) with time zone,
  	"version_returns_page_id" integer,
  	"version_delivery_page_id" integer,
  	"version_payment_page_id" integer,
  	"version_privacy_page_id" integer,
  	"version_terms_page_id" integer,
  	"version_access_page_id" integer,
  	"version_pay_minutes" numeric DEFAULT 30 NOT NULL,
  	"version_client_hours" numeric DEFAULT 72 NOT NULL,
  	"version_max_online" numeric DEFAULT 500000 NOT NULL,
  	"version_upi_limit" numeric DEFAULT 100000 NOT NULL,
  	"version_payment_note" varchar,
  	"version_bank_details" varchar,
  	"version_refund_days" numeric DEFAULT 10 NOT NULL,
  	"version_delivery_days" numeric DEFAULT 14 NOT NULL,
  	"version_courier_name" varchar,
  	"version_courier_contract" varchar,
  	"version_courier_limit" numeric,
  	"version_courier_insurer" varchar,
  	"version_courier_missing" numeric DEFAULT 7 NOT NULL,
  	"version_courier_claim" numeric DEFAULT 18 NOT NULL,
  	"version_check_from" timestamp(3) with time zone,
  	"version_check_to" timestamp(3) with time zone,
  	"version_checked_by" varchar,
  	"version_check_fixed" timestamp(3) with time zone,
  	"version_signed_on" timestamp(3) with time zone,
  	"version_signed_by" varchar,
  	"version_keep_unpaid_days" numeric DEFAULT 7 NOT NULL,
  	"version_keep_pan_days" numeric DEFAULT 30 NOT NULL,
  	"version_enquiry_months" numeric DEFAULT 13 NOT NULL,
  	"version_mail_proven_at" timestamp(3) with time zone,
  	"version_mail_proven_for" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "_selling_v_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  ALTER TABLE "pieces" ALTER COLUMN "availability" SET DATA TYPE text;
  ALTER TABLE "pieces" ALTER COLUMN "availability" SET DEFAULT 'available'::text;
  DROP TYPE "public"."enum_pieces_availability";
  CREATE TYPE "public"."enum_pieces_availability" AS ENUM('available', 'made-to-order');
  ALTER TABLE "pieces" ALTER COLUMN "availability" SET DEFAULT 'available'::"public"."enum_pieces_availability";
  ALTER TABLE "pieces" ALTER COLUMN "availability" SET DATA TYPE "public"."enum_pieces_availability" USING "availability"::"public"."enum_pieces_availability";
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_availability" SET DATA TYPE text;
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_availability" SET DEFAULT 'available'::text;
  DROP TYPE "public"."enum__pieces_v_version_availability";
  CREATE TYPE "public"."enum__pieces_v_version_availability" AS ENUM('available', 'made-to-order');
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_availability" SET DEFAULT 'available'::"public"."enum__pieces_v_version_availability";
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_availability" SET DATA TYPE "public"."enum__pieces_v_version_availability" USING "version_availability"::"public"."enum__pieces_v_version_availability";
  ALTER TABLE "facts" ALTER COLUMN "order_terms" SET DEFAULT 'The price includes GST and insured delivery within India. You can cancel without charge until we pack the piece. You can also return it if you change your mind: tell us within 7 days of delivery. Trying it on is fine; it must not have been worn beyond that, and its certificate, if it has one, comes back with it. We have it collected at an address in India, insured, at our cost, or you bring it to a boutique, and we refund what you paid. If it is faulty, not as described, or later than promised, you choose: we repair it, replace it if we can, or take it back and refund you in full. Exchange, buy-back and a guarantee are part of your order only if we write them into it. Your rights when a piece is faulty do not depend on that.';
  ALTER TABLE "pieces_stones" ADD COLUMN "origin" "enum_pieces_stones_origin";
  ALTER TABLE "pieces_stones" ADD COLUMN "treatment" varchar;
  ALTER TABLE "pieces" ADD COLUMN "huid" varchar;
  ALTER TABLE "pieces" ADD COLUMN "hallmark_exempt" "enum_pieces_hallmark_exempt";
  ALTER TABLE "pieces" ADD COLUMN "is_ring" boolean;
  ALTER TABLE "pieces" ADD COLUMN "ring_inside" numeric;
  ALTER TABLE "pieces" ADD COLUMN "hallmark_charge" numeric;
  ALTER TABLE "pieces" ADD COLUMN "price_again" numeric;
  ALTER TABLE "pieces" ADD COLUMN "promise_days" numeric;
  ALTER TABLE "pieces" ADD COLUMN "lies_at_id" integer;
  ALTER TABLE "_pieces_v_version_stones" ADD COLUMN "origin" "enum__pieces_v_version_stones_origin";
  ALTER TABLE "_pieces_v_version_stones" ADD COLUMN "treatment" varchar;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_huid" varchar;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_hallmark_exempt" "enum__pieces_v_version_hallmark_exempt";
  ALTER TABLE "_pieces_v" ADD COLUMN "version_is_ring" boolean;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_ring_inside" numeric;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_hallmark_charge" numeric;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_price_again" numeric;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_promise_days" numeric;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_lies_at_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "orders_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "order_events_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "complaints_id" integer;
  ALTER TABLE "site_settings" ADD COLUMN "complaints_title" varchar;
  ALTER TABLE "site_settings" ADD COLUMN "complaints_phone" varchar;
  ALTER TABLE "site_settings" ADD COLUMN "complaints_landline" varchar;
  ALTER TABLE "site_settings" ADD COLUMN "complaints_email" varchar;
  ALTER TABLE "site_settings" ADD COLUMN "complaints_nodal_officer" varchar;
  ALTER TABLE "facts" ADD COLUMN "made_to_order_terms" varchar DEFAULT 'The price includes GST and insured delivery within India. This piece is made for you. You can cancel it without charge until we write to you that work has begun, at the earliest 24 hours after your payment. From then on you can no longer cancel or return it because you change your mind. If it is faulty, not what we agreed, or later than the promised date, you choose: we repair it, replace it if we can, or take it back and refund you in full. If we have to wait for your answer about the size or your PAN, we write to you with a new date. Exchange, buy-back and a guarantee are part of your order only if we write them into it. Your rights when a piece is faulty do not depend on that.';
  ALTER TABLE "orders" ADD CONSTRAINT "orders_came_from_id_orders_id_fk" FOREIGN KEY ("came_from_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_piece_id_pieces_id_fk" FOREIGN KEY ("piece_id") REFERENCES "public"."pieces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_collect_at_id_boutiques_id_fk" FOREIGN KEY ("collect_at_id") REFERENCES "public"."boutiques"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_handler_id_users_id_fk" FOREIGN KEY ("handler_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_handler_at_id_boutiques_id_fk" FOREIGN KEY ("handler_at_id") REFERENCES "public"."boutiques"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "order_events" ADD CONSTRAINT "order_events_complaint_id_complaints_id_fk" FOREIGN KEY ("complaint_id") REFERENCES "public"."complaints"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "order_events" ADD CONSTRAINT "order_events_by_id_users_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "complaints" ADD CONSTRAINT "complaints_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "selling" ADD CONSTRAINT "selling_returns_page_id_policies_id_fk" FOREIGN KEY ("returns_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "selling" ADD CONSTRAINT "selling_delivery_page_id_policies_id_fk" FOREIGN KEY ("delivery_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "selling" ADD CONSTRAINT "selling_payment_page_id_policies_id_fk" FOREIGN KEY ("payment_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "selling" ADD CONSTRAINT "selling_privacy_page_id_policies_id_fk" FOREIGN KEY ("privacy_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "selling" ADD CONSTRAINT "selling_terms_page_id_policies_id_fk" FOREIGN KEY ("terms_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "selling" ADD CONSTRAINT "selling_access_page_id_policies_id_fk" FOREIGN KEY ("access_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "selling_texts" ADD CONSTRAINT "selling_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."selling"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_selling_v" ADD CONSTRAINT "_selling_v_version_returns_page_id_policies_id_fk" FOREIGN KEY ("version_returns_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_selling_v" ADD CONSTRAINT "_selling_v_version_delivery_page_id_policies_id_fk" FOREIGN KEY ("version_delivery_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_selling_v" ADD CONSTRAINT "_selling_v_version_payment_page_id_policies_id_fk" FOREIGN KEY ("version_payment_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_selling_v" ADD CONSTRAINT "_selling_v_version_privacy_page_id_policies_id_fk" FOREIGN KEY ("version_privacy_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_selling_v" ADD CONSTRAINT "_selling_v_version_terms_page_id_policies_id_fk" FOREIGN KEY ("version_terms_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_selling_v" ADD CONSTRAINT "_selling_v_version_access_page_id_policies_id_fk" FOREIGN KEY ("version_access_page_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_selling_v_texts" ADD CONSTRAINT "_selling_v_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_selling_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "orders_state_idx" ON "orders" USING btree ("state");
  CREATE UNIQUE INDEX "orders_reference_idx" ON "orders" USING btree ("reference");
  CREATE UNIQUE INDEX "orders_number_idx" ON "orders" USING btree ("number");
  CREATE UNIQUE INDEX "orders_token_idx" ON "orders" USING btree ("token");
  CREATE INDEX "orders_sender_idx" ON "orders" USING btree ("sender");
  CREATE INDEX "orders_came_from_idx" ON "orders" USING btree ("came_from_id");
  CREATE INDEX "orders_piece_idx" ON "orders" USING btree ("piece_id");
  CREATE UNIQUE INDEX "orders_holds_piece_idx" ON "orders" USING btree ("holds_piece");
  CREATE INDEX "orders_phone_clean_idx" ON "orders" USING btree ("phone_clean");
  CREATE INDEX "orders_collect_at_idx" ON "orders" USING btree ("collect_at_id");
  CREATE UNIQUE INDEX "orders_link_id_idx" ON "orders" USING btree ("link_id");
  CREATE INDEX "orders_rzp_order_id_idx" ON "orders" USING btree ("rzp_order_id");
  CREATE UNIQUE INDEX "orders_payment_id_idx" ON "orders" USING btree ("payment_id");
  CREATE INDEX "orders_handler_idx" ON "orders" USING btree ("handler_id");
  CREATE INDEX "orders_handler_at_idx" ON "orders" USING btree ("handler_at_id");
  CREATE INDEX "orders_updated_at_idx" ON "orders" USING btree ("updated_at");
  CREATE INDEX "orders_created_at_idx" ON "orders" USING btree ("created_at");
  CREATE INDEX "order_events_order_idx" ON "order_events" USING btree ("order_id");
  CREATE INDEX "order_events_complaint_idx" ON "order_events" USING btree ("complaint_id");
  CREATE INDEX "order_events_at_idx" ON "order_events" USING btree ("at");
  CREATE INDEX "order_events_kind_idx" ON "order_events" USING btree ("kind");
  CREATE INDEX "order_events_by_idx" ON "order_events" USING btree ("by_id");
  CREATE UNIQUE INDEX "order_events_key_idx" ON "order_events" USING btree ("key");
  CREATE INDEX "order_events_due_at_idx" ON "order_events" USING btree ("due_at");
  CREATE INDEX "order_events_updated_at_idx" ON "order_events" USING btree ("updated_at");
  CREATE INDEX "order_events_created_at_idx" ON "order_events" USING btree ("created_at");
  CREATE UNIQUE INDEX "complaints_number_idx" ON "complaints" USING btree ("number");
  CREATE INDEX "complaints_order_idx" ON "complaints" USING btree ("order_id");
  CREATE INDEX "complaints_state_idx" ON "complaints" USING btree ("state");
  CREATE INDEX "complaints_sender_idx" ON "complaints" USING btree ("sender");
  CREATE INDEX "complaints_updated_at_idx" ON "complaints" USING btree ("updated_at");
  CREATE INDEX "complaints_created_at_idx" ON "complaints" USING btree ("created_at");
  CREATE INDEX "selling_returns_page_idx" ON "selling" USING btree ("returns_page_id");
  CREATE INDEX "selling_delivery_page_idx" ON "selling" USING btree ("delivery_page_id");
  CREATE INDEX "selling_payment_page_idx" ON "selling" USING btree ("payment_page_id");
  CREATE INDEX "selling_privacy_page_idx" ON "selling" USING btree ("privacy_page_id");
  CREATE INDEX "selling_terms_page_idx" ON "selling" USING btree ("terms_page_id");
  CREATE INDEX "selling_access_page_idx" ON "selling" USING btree ("access_page_id");
  CREATE INDEX "selling_texts_order_parent" ON "selling_texts" USING btree ("order","parent_id");
  CREATE INDEX "_selling_v_version_version_returns_page_idx" ON "_selling_v" USING btree ("version_returns_page_id");
  CREATE INDEX "_selling_v_version_version_delivery_page_idx" ON "_selling_v" USING btree ("version_delivery_page_id");
  CREATE INDEX "_selling_v_version_version_payment_page_idx" ON "_selling_v" USING btree ("version_payment_page_id");
  CREATE INDEX "_selling_v_version_version_privacy_page_idx" ON "_selling_v" USING btree ("version_privacy_page_id");
  CREATE INDEX "_selling_v_version_version_terms_page_idx" ON "_selling_v" USING btree ("version_terms_page_id");
  CREATE INDEX "_selling_v_version_version_access_page_idx" ON "_selling_v" USING btree ("version_access_page_id");
  CREATE INDEX "_selling_v_created_at_idx" ON "_selling_v" USING btree ("created_at");
  CREATE INDEX "_selling_v_updated_at_idx" ON "_selling_v" USING btree ("updated_at");
  CREATE INDEX "_selling_v_texts_order_parent" ON "_selling_v_texts" USING btree ("order","parent_id");
  ALTER TABLE "pieces" ADD CONSTRAINT "pieces_lies_at_id_boutiques_id_fk" FOREIGN KEY ("lies_at_id") REFERENCES "public"."boutiques"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pieces_v" ADD CONSTRAINT "_pieces_v_version_lies_at_id_boutiques_id_fk" FOREIGN KEY ("version_lies_at_id") REFERENCES "public"."boutiques"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_orders_fk" FOREIGN KEY ("orders_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_order_events_fk" FOREIGN KEY ("order_events_id") REFERENCES "public"."order_events"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_complaints_fk" FOREIGN KEY ("complaints_id") REFERENCES "public"."complaints"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pieces_lies_at_idx" ON "pieces" USING btree ("lies_at_id");
  CREATE INDEX "_pieces_v_version_version_lies_at_idx" ON "_pieces_v" USING btree ("version_lies_at_id");
  CREATE INDEX "payload_locked_documents_rels_orders_id_idx" ON "payload_locked_documents_rels" USING btree ("orders_id");
  CREATE INDEX "payload_locked_documents_rels_order_events_id_idx" ON "payload_locked_documents_rels" USING btree ("order_events_id");
  CREATE INDEX "payload_locked_documents_rels_complaints_id_idx" ON "payload_locked_documents_rels" USING btree ("complaints_id");
  ALTER TABLE "pieces" DROP COLUMN "purity";
  ALTER TABLE "pieces" DROP COLUMN "hallmark";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_purity";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_hallmark";
  -- By hand: one box became two, a telephone number and an e-mail address.
  UPDATE "site_settings" SET "complaints_email" = CASE WHEN "complaints_contact" LIKE '%@%' THEN "complaints_contact" END, "complaints_phone" = CASE WHEN "complaints_contact" NOT LIKE '%@%' THEN "complaints_contact" END;
  -- By hand: where nobody has touched the terms, the new ones stand from now on. The old ones were never shown.
  UPDATE "facts" SET "order_terms" = DEFAULT WHERE "order_terms" = 'Prices include GST. Delivery is by insured courier, signed for, at no extra charge. Made-to-order pieces are not refundable. Ready pieces may be returned within 7 days, unworn and with their certificate.';
  ALTER TABLE "site_settings" DROP COLUMN "complaints_contact";`)
}

// As Payload made it, but for three "IF EXISTS": those constraints go together with the tables they point to.
export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_pieces_availability" ADD VALUE 'sold';
  ALTER TYPE "public"."enum__pieces_v_version_availability" ADD VALUE 'sold';
  ALTER TABLE "orders" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "order_events" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "complaints" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "selling" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "selling_texts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_selling_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_selling_v_texts" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "orders" CASCADE;
  DROP TABLE "order_events" CASCADE;
  DROP TABLE "complaints" CASCADE;
  DROP TABLE "selling" CASCADE;
  DROP TABLE "selling_texts" CASCADE;
  DROP TABLE "_selling_v" CASCADE;
  DROP TABLE "_selling_v_texts" CASCADE;
  ALTER TABLE "pieces" DROP CONSTRAINT "pieces_lies_at_id_boutiques_id_fk";
  
  ALTER TABLE "_pieces_v" DROP CONSTRAINT "_pieces_v_version_lies_at_id_boutiques_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_orders_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_order_events_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_complaints_fk";
  
  ALTER TABLE "pieces" ALTER COLUMN "gold_purity" SET DATA TYPE text;
  ALTER TABLE "pieces" ALTER COLUMN "gold_purity" SET DEFAULT '18kt'::text;
  DROP TYPE "public"."enum_pieces_gold_purity";
  CREATE TYPE "public"."enum_pieces_gold_purity" AS ENUM('18kt', '22kt', '24kt');
  ALTER TABLE "pieces" ALTER COLUMN "gold_purity" SET DEFAULT '18kt'::"public"."enum_pieces_gold_purity";
  ALTER TABLE "pieces" ALTER COLUMN "gold_purity" SET DATA TYPE "public"."enum_pieces_gold_purity" USING "gold_purity"::"public"."enum_pieces_gold_purity";
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_gold_purity" SET DATA TYPE text;
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_gold_purity" SET DEFAULT '18kt'::text;
  DROP TYPE "public"."enum__pieces_v_version_gold_purity";
  CREATE TYPE "public"."enum__pieces_v_version_gold_purity" AS ENUM('18kt', '22kt', '24kt');
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_gold_purity" SET DEFAULT '18kt'::"public"."enum__pieces_v_version_gold_purity";
  ALTER TABLE "_pieces_v" ALTER COLUMN "version_gold_purity" SET DATA TYPE "public"."enum__pieces_v_version_gold_purity" USING "version_gold_purity"::"public"."enum__pieces_v_version_gold_purity";
  DROP INDEX "pieces_lies_at_idx";
  DROP INDEX "_pieces_v_version_version_lies_at_idx";
  DROP INDEX "payload_locked_documents_rels_orders_id_idx";
  DROP INDEX "payload_locked_documents_rels_order_events_id_idx";
  DROP INDEX "payload_locked_documents_rels_complaints_id_idx";
  ALTER TABLE "facts" ALTER COLUMN "order_terms" SET DEFAULT 'Prices include GST. Delivery is by insured courier, signed for, at no extra charge. Made-to-order pieces are not refundable. Ready pieces may be returned within 7 days, unworn and with their certificate.';
  ALTER TABLE "pieces" ADD COLUMN "purity" varchar;
  ALTER TABLE "pieces" ADD COLUMN "hallmark" varchar;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_purity" varchar;
  ALTER TABLE "_pieces_v" ADD COLUMN "version_hallmark" varchar;
  ALTER TABLE "site_settings" ADD COLUMN "complaints_contact" varchar;
  ALTER TABLE "pieces_stones" DROP COLUMN "origin";
  ALTER TABLE "pieces_stones" DROP COLUMN "treatment";
  ALTER TABLE "pieces" DROP COLUMN "huid";
  ALTER TABLE "pieces" DROP COLUMN "hallmark_exempt";
  ALTER TABLE "pieces" DROP COLUMN "is_ring";
  ALTER TABLE "pieces" DROP COLUMN "ring_inside";
  ALTER TABLE "pieces" DROP COLUMN "hallmark_charge";
  ALTER TABLE "pieces" DROP COLUMN "price_again";
  ALTER TABLE "pieces" DROP COLUMN "promise_days";
  ALTER TABLE "pieces" DROP COLUMN "lies_at_id";
  ALTER TABLE "_pieces_v_version_stones" DROP COLUMN "origin";
  ALTER TABLE "_pieces_v_version_stones" DROP COLUMN "treatment";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_huid";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_hallmark_exempt";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_is_ring";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_ring_inside";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_hallmark_charge";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_price_again";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_promise_days";
  ALTER TABLE "_pieces_v" DROP COLUMN "version_lies_at_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "orders_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "order_events_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "complaints_id";
  ALTER TABLE "site_settings" DROP COLUMN "complaints_title";
  ALTER TABLE "site_settings" DROP COLUMN "complaints_phone";
  ALTER TABLE "site_settings" DROP COLUMN "complaints_landline";
  ALTER TABLE "site_settings" DROP COLUMN "complaints_email";
  ALTER TABLE "site_settings" DROP COLUMN "complaints_nodal_officer";
  ALTER TABLE "facts" DROP COLUMN "made_to_order_terms";
  DROP TYPE "public"."enum_pieces_stones_origin";
  DROP TYPE "public"."enum_pieces_hallmark_exempt";
  DROP TYPE "public"."enum__pieces_v_version_stones_origin";
  DROP TYPE "public"."enum__pieces_v_version_hallmark_exempt";
  DROP TYPE "public"."enum_orders_mode";
  DROP TYPE "public"."enum_orders_state";
  DROP TYPE "public"."enum_orders_delivery";
  DROP TYPE "public"."enum_orders_state_code";
  DROP TYPE "public"."enum_orders_pan_proof";
  DROP TYPE "public"."enum_orders_attempt";
  DROP TYPE "public"."enum_orders_settled_by";
  DROP TYPE "public"."enum_orders_return_why";
  DROP TYPE "public"."enum_orders_return_wish";
  DROP TYPE "public"."enum_orders_dispute";
  DROP TYPE "public"."enum_order_events_kind";
  DROP TYPE "public"."enum_order_events_to";
  DROP TYPE "public"."enum_complaints_via";
  DROP TYPE "public"."enum_complaints_copy_sent_by";
  DROP TYPE "public"."enum_complaints_state";
  DROP TYPE "public"."enum_selling_business_form";
  DROP TYPE "public"."enum__selling_v_version_business_form";`)
}
