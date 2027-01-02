import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_pieces_images_role" AS ENUM('hero', 'on-body', 'detail', 'scale', 'sketch', 'packaging');
  CREATE TYPE "public"."enum_pieces_stones_origin" AS ENUM('natural', 'laboratory-grown');
  CREATE TYPE "public"."enum_pieces_hallmark_exempt" AS ENUM('under-2-grams', 'kundan-polki-jadau');
  CREATE TYPE "public"."enum_pieces_certificate_lab" AS ENUM('GIA', 'IGI', 'Other');
  CREATE TYPE "public"."enum_pieces_gold_purity" AS ENUM('9kt', '14kt', '18kt', '20kt', '22kt', '23kt', '24kt', 'none');
  CREATE TYPE "public"."enum_pieces_selling_mode" AS ENUM('buy', 'enquire');
  CREATE TYPE "public"."enum_pieces_availability" AS ENUM('available', 'made-to-order');
  CREATE TYPE "public"."enum_pieces_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__pieces_v_version_images_role" AS ENUM('hero', 'on-body', 'detail', 'scale', 'sketch', 'packaging');
  CREATE TYPE "public"."enum__pieces_v_version_stones_origin" AS ENUM('natural', 'laboratory-grown');
  CREATE TYPE "public"."enum__pieces_v_version_hallmark_exempt" AS ENUM('under-2-grams', 'kundan-polki-jadau');
  CREATE TYPE "public"."enum__pieces_v_version_certificate_lab" AS ENUM('GIA', 'IGI', 'Other');
  CREATE TYPE "public"."enum__pieces_v_version_gold_purity" AS ENUM('9kt', '14kt', '18kt', '20kt', '22kt', '23kt', '24kt', 'none');
  CREATE TYPE "public"."enum__pieces_v_version_selling_mode" AS ENUM('buy', 'enquire');
  CREATE TYPE "public"."enum__pieces_v_version_availability" AS ENUM('available', 'made-to-order');
  CREATE TYPE "public"."enum__pieces_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_collections_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__collections_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_journal_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__journal_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_faqs_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__faqs_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_bridal_stories_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__bridal_stories_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_case_studies_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__case_studies_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_testimonials_kind" AS ENUM('testimonial', 'press');
  CREATE TYPE "public"."enum_pages_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__pages_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_policies_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__policies_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_boutiques_hours_days" AS ENUM('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday');
  CREATE TYPE "public"."enum_boutiques_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__boutiques_v_version_hours_days" AS ENUM('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday');
  CREATE TYPE "public"."enum__boutiques_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum_media_provenance" AS ENUM('original', 'ai-extended');
  CREATE TYPE "public"."enum_documents_kind" AS ENUM('Consent', 'Certificate', 'Other');
  CREATE TYPE "public"."enum_enquiries_status" AS ENUM('new', 'in-hand', 'done');
  CREATE TYPE "public"."enum_enquiries_mail" AS ENUM('waiting', 'sent', 'failed', 'many', 'doubtful', 'off', 'given-up', 'marked');
  CREATE TYPE "public"."enum_users_role" AS ENUM('owner', 'editor', 'contributor');
  CREATE TYPE "public"."enum_leftovers_library" AS ENUM('documents', 'media');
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
  CREATE TYPE "public"."enum_payload_jobs_log_task_slug" AS ENUM('inline', 'mail-enquiry', 'mail-held-back', 'schedulePublish');
  CREATE TYPE "public"."enum_payload_jobs_log_state" AS ENUM('failed', 'succeeded');
  CREATE TYPE "public"."enum_payload_jobs_task_slug" AS ENUM('inline', 'mail-enquiry', 'mail-held-back', 'schedulePublish');
  CREATE TYPE "public"."enum_home_parts_part" AS ENUM('boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal');
  CREATE TYPE "public"."enum__home_v_version_parts_part" AS ENUM('boutique', 'custom', 'brides', 'methodology', 'heritage', 'maison', 'journal');
  CREATE TYPE "public"."enum_site_settings_second_step" AS ENUM('nobody', 'owner', 'everybody');
  CREATE TYPE "public"."enum_selling_business_form" AS ENUM('proprietorship', 'partnership', 'llp', 'company');
  CREATE TYPE "public"."enum__selling_v_version_business_form" AS ENUM('proprietorship', 'partnership', 'llp', 'company');
  CREATE TABLE "pieces_images" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"role" "enum_pieces_images_role" DEFAULT 'detail'
  );
  
  CREATE TABLE "pieces_spin" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "pieces_stones" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"type" varchar,
  	"shape" varchar,
  	"count" numeric,
  	"carat" numeric,
  	"colour" varchar,
  	"clarity" varchar,
  	"cut" varchar,
  	"origin" "enum_pieces_stones_origin",
  	"treatment" varchar,
  	"setting" varchar
  );
  
  CREATE TABLE "pieces" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"slug" varchar,
  	"published_slug" varchar,
  	"reference" varchar,
  	"category" varchar,
  	"collection_id" integer,
  	"short_description" varchar,
  	"description" jsonb,
  	"design_story" jsonb,
  	"film_id" integer,
  	"metal" varchar,
  	"dimensions" varchar,
  	"gross_weight" numeric,
  	"net_weight" numeric,
  	"huid" varchar,
  	"hallmark_exempt" "enum_pieces_hallmark_exempt",
  	"is_ring" boolean,
  	"sizes" varchar,
  	"ring_inside" numeric,
  	"certificate_lab" "enum_pieces_certificate_lab",
  	"certificate_number" varchar,
  	"certificate_file_id" integer,
  	"gold_weight" numeric,
  	"gold_purity" "enum_pieces_gold_purity" DEFAULT '18kt',
  	"diamond_value" numeric,
  	"coloured_stone_value" numeric,
  	"labour" numeric,
  	"hallmark_charge" numeric,
  	"selling_mode" "enum_pieces_selling_mode" DEFAULT 'buy',
  	"price" numeric,
  	"price_again" numeric,
  	"price_note" varchar,
  	"availability" "enum_pieces_availability" DEFAULT 'available',
  	"promise_days" numeric,
  	"lead_time" varchar,
  	"lies_at_id" integer,
  	"customisable" varchar,
  	"care" varchar,
  	"layout" jsonb,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"seo_image_id" integer,
  	"seo_canonical" varchar,
  	"seo_noindex" boolean,
  	"featured" boolean,
  	"sort_order" numeric,
  	"saved_by" numeric,
  	"saved_from" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone,
  	"_status" "enum_pieces_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "pieces_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pieces_id" integer,
  	"bridal_stories_id" integer
  );
  
  CREATE TABLE "_pieces_v_version_images" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"role" "enum__pieces_v_version_images_role" DEFAULT 'detail',
  	"_uuid" varchar
  );
  
  CREATE TABLE "_pieces_v_version_spin" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_pieces_v_version_stones" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"type" varchar,
  	"shape" varchar,
  	"count" numeric,
  	"carat" numeric,
  	"colour" varchar,
  	"clarity" varchar,
  	"cut" varchar,
  	"origin" "enum__pieces_v_version_stones_origin",
  	"treatment" varchar,
  	"setting" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_pieces_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_name" varchar,
  	"version_slug" varchar,
  	"version_published_slug" varchar,
  	"version_reference" varchar,
  	"version_category" varchar,
  	"version_collection_id" integer,
  	"version_short_description" varchar,
  	"version_description" jsonb,
  	"version_design_story" jsonb,
  	"version_film_id" integer,
  	"version_metal" varchar,
  	"version_dimensions" varchar,
  	"version_gross_weight" numeric,
  	"version_net_weight" numeric,
  	"version_huid" varchar,
  	"version_hallmark_exempt" "enum__pieces_v_version_hallmark_exempt",
  	"version_is_ring" boolean,
  	"version_sizes" varchar,
  	"version_ring_inside" numeric,
  	"version_certificate_lab" "enum__pieces_v_version_certificate_lab",
  	"version_certificate_number" varchar,
  	"version_certificate_file_id" integer,
  	"version_gold_weight" numeric,
  	"version_gold_purity" "enum__pieces_v_version_gold_purity" DEFAULT '18kt',
  	"version_diamond_value" numeric,
  	"version_coloured_stone_value" numeric,
  	"version_labour" numeric,
  	"version_hallmark_charge" numeric,
  	"version_selling_mode" "enum__pieces_v_version_selling_mode" DEFAULT 'buy',
  	"version_price" numeric,
  	"version_price_again" numeric,
  	"version_price_note" varchar,
  	"version_availability" "enum__pieces_v_version_availability" DEFAULT 'available',
  	"version_promise_days" numeric,
  	"version_lead_time" varchar,
  	"version_lies_at_id" integer,
  	"version_customisable" varchar,
  	"version_care" varchar,
  	"version_layout" jsonb,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"version_seo_image_id" integer,
  	"version_seo_canonical" varchar,
  	"version_seo_noindex" boolean,
  	"version_featured" boolean,
  	"version_sort_order" numeric,
  	"version_saved_by" numeric,
  	"version_saved_from" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version_deleted_at" timestamp(3) with time zone,
  	"version__status" "enum__pieces_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "_pieces_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pieces_id" integer,
  	"bridal_stories_id" integer
  );
  
  CREATE TABLE "collections_films" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "collections" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"slug" varchar,
  	"published_slug" varchar,
  	"concept" jsonb,
  	"hero_id" integer,
  	"season" varchar,
  	"layout" jsonb,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"seo_image_id" integer,
  	"seo_canonical" varchar,
  	"seo_noindex" boolean,
  	"sort_order" numeric,
  	"saved_by" numeric,
  	"saved_from" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone,
  	"_status" "enum_collections_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "collections_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pieces_id" integer
  );
  
  CREATE TABLE "_collections_v_version_films" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_collections_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_name" varchar,
  	"version_slug" varchar,
  	"version_published_slug" varchar,
  	"version_concept" jsonb,
  	"version_hero_id" integer,
  	"version_season" varchar,
  	"version_layout" jsonb,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"version_seo_image_id" integer,
  	"version_seo_canonical" varchar,
  	"version_seo_noindex" boolean,
  	"version_sort_order" numeric,
  	"version_saved_by" numeric,
  	"version_saved_from" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version_deleted_at" timestamp(3) with time zone,
  	"version__status" "enum__collections_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "_collections_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pieces_id" integer
  );
  
  CREATE TABLE "journal_films" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "journal_takeaways" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "journal_sources" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"url" varchar
  );
  
  CREATE TABLE "journal" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"slug" varchar,
  	"published_slug" varchar,
  	"subtitle" varchar,
  	"summary" varchar,
  	"direct_answer" varchar,
  	"cover_id" integer,
  	"layout" jsonb,
  	"author_id" integer,
  	"category" varchar,
  	"published_on" timestamp(3) with time zone,
  	"updated_on" timestamp(3) with time zone,
  	"reading_time" numeric,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"seo_image_id" integer,
  	"seo_canonical" varchar,
  	"seo_noindex" boolean,
  	"featured" boolean,
  	"sort_order" numeric,
  	"saved_by" numeric,
  	"saved_from" varchar,
  	"prepared" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone,
  	"_status" "enum_journal_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "journal_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "journal_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"faqs_id" integer,
  	"pieces_id" integer,
  	"journal_id" integer
  );
  
  CREATE TABLE "_journal_v_version_films" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_journal_v_version_takeaways" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"text" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_journal_v_version_sources" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"url" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_journal_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar,
  	"version_slug" varchar,
  	"version_published_slug" varchar,
  	"version_subtitle" varchar,
  	"version_summary" varchar,
  	"version_direct_answer" varchar,
  	"version_cover_id" integer,
  	"version_layout" jsonb,
  	"version_author_id" integer,
  	"version_category" varchar,
  	"version_published_on" timestamp(3) with time zone,
  	"version_updated_on" timestamp(3) with time zone,
  	"version_reading_time" numeric,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"version_seo_image_id" integer,
  	"version_seo_canonical" varchar,
  	"version_seo_noindex" boolean,
  	"version_featured" boolean,
  	"version_sort_order" numeric,
  	"version_saved_by" numeric,
  	"version_saved_from" varchar,
  	"version_prepared" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version_deleted_at" timestamp(3) with time zone,
  	"version__status" "enum__journal_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "_journal_v_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "_journal_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"faqs_id" integer,
  	"pieces_id" integer,
  	"journal_id" integer
  );
  
  CREATE TABLE "faqs" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"question" varchar,
  	"answer" varchar,
  	"detail" jsonb,
  	"category" varchar,
  	"sort_order" numeric,
  	"last_reviewed" timestamp(3) with time zone,
  	"saved_by" numeric,
  	"saved_from" varchar,
  	"prepared" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone,
  	"_status" "enum_faqs_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "_faqs_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_question" varchar,
  	"version_answer" varchar,
  	"version_detail" jsonb,
  	"version_category" varchar,
  	"version_sort_order" numeric,
  	"version_last_reviewed" timestamp(3) with time zone,
  	"version_saved_by" numeric,
  	"version_saved_from" varchar,
  	"version_prepared" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version_deleted_at" timestamp(3) with time zone,
  	"version__status" "enum__faqs_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "authors" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"credentials" varchar NOT NULL,
  	"portrait_id" integer,
  	"biography" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "bridal_stories_gallery" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "bridal_stories_films" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "bridal_stories_sketches" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "bridal_stories_pieces_described" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"description" varchar,
  	"image_id" integer
  );
  
  CREATE TABLE "bridal_stories_credits" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"role" varchar,
  	"name" varchar,
  	"link" varchar
  );
  
  CREATE TABLE "bridal_stories" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"slug" varchar,
  	"published_slug" varchar,
  	"bride_name" varchar,
  	"consent_confirmed" boolean,
  	"consent_document_id" integer,
  	"consent_covers_ai" boolean,
  	"consent_signed_on" timestamp(3) with time zone,
  	"consent_taken_back_on" timestamp(3) with time zone,
  	"consent_notes" varchar,
  	"wedding_date" timestamp(3) with time zone,
  	"location" varchar,
  	"venue" varchar,
  	"tradition" varchar,
  	"hero_id" integer,
  	"layout" jsonb,
  	"quote" varchar,
  	"time_taken" varchar,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"seo_image_id" integer,
  	"seo_canonical" varchar,
  	"seo_noindex" boolean,
  	"featured" boolean,
  	"sort_order" numeric,
  	"saved_by" numeric,
  	"saved_from" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone,
  	"_status" "enum_bridal_stories_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "bridal_stories_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pieces_id" integer
  );
  
  CREATE TABLE "_bridal_stories_v_version_gallery" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_bridal_stories_v_version_films" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_bridal_stories_v_version_sketches" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_bridal_stories_v_version_pieces_described" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"description" varchar,
  	"image_id" integer,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_bridal_stories_v_version_credits" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"role" varchar,
  	"name" varchar,
  	"link" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_bridal_stories_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar,
  	"version_slug" varchar,
  	"version_published_slug" varchar,
  	"version_bride_name" varchar,
  	"version_consent_confirmed" boolean,
  	"version_consent_document_id" integer,
  	"version_consent_covers_ai" boolean,
  	"version_consent_signed_on" timestamp(3) with time zone,
  	"version_consent_taken_back_on" timestamp(3) with time zone,
  	"version_consent_notes" varchar,
  	"version_wedding_date" timestamp(3) with time zone,
  	"version_location" varchar,
  	"version_venue" varchar,
  	"version_tradition" varchar,
  	"version_hero_id" integer,
  	"version_layout" jsonb,
  	"version_quote" varchar,
  	"version_time_taken" varchar,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"version_seo_image_id" integer,
  	"version_seo_canonical" varchar,
  	"version_seo_noindex" boolean,
  	"version_featured" boolean,
  	"version_sort_order" numeric,
  	"version_saved_by" numeric,
  	"version_saved_from" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version_deleted_at" timestamp(3) with time zone,
  	"version__status" "enum__bridal_stories_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "_bridal_stories_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pieces_id" integer
  );
  
  CREATE TABLE "case_studies_sketches" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "case_studies_cad" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "case_studies_making" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"text" varchar,
  	"media_id" integer
  );
  
  CREATE TABLE "case_studies_finished" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "case_studies" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"slug" varchar,
  	"published_slug" varchar,
  	"consent_confirmed" boolean,
  	"consent_document_id" integer,
  	"consent_covers_ai" boolean,
  	"consent_signed_on" timestamp(3) with time zone,
  	"consent_taken_back_on" timestamp(3) with time zone,
  	"consent_notes" varchar,
  	"brief" jsonb,
  	"stone_selection" jsonb,
  	"time_taken" varchar,
  	"client_quote" varchar,
  	"layout" jsonb,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"seo_image_id" integer,
  	"seo_canonical" varchar,
  	"seo_noindex" boolean,
  	"featured" boolean,
  	"sort_order" numeric,
  	"saved_by" numeric,
  	"saved_from" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone,
  	"_status" "enum_case_studies_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "_case_studies_v_version_sketches" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_case_studies_v_version_cad" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_case_studies_v_version_making" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"text" varchar,
  	"media_id" integer,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_case_studies_v_version_finished" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_case_studies_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar,
  	"version_slug" varchar,
  	"version_published_slug" varchar,
  	"version_consent_confirmed" boolean,
  	"version_consent_document_id" integer,
  	"version_consent_covers_ai" boolean,
  	"version_consent_signed_on" timestamp(3) with time zone,
  	"version_consent_taken_back_on" timestamp(3) with time zone,
  	"version_consent_notes" varchar,
  	"version_brief" jsonb,
  	"version_stone_selection" jsonb,
  	"version_time_taken" varchar,
  	"version_client_quote" varchar,
  	"version_layout" jsonb,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"version_seo_image_id" integer,
  	"version_seo_canonical" varchar,
  	"version_seo_noindex" boolean,
  	"version_featured" boolean,
  	"version_sort_order" numeric,
  	"version_saved_by" numeric,
  	"version_saved_from" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version_deleted_at" timestamp(3) with time zone,
  	"version__status" "enum__case_studies_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "testimonials" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"kind" "enum_testimonials_kind" DEFAULT 'testimonial',
  	"source" varchar NOT NULL,
  	"text" varchar NOT NULL,
  	"date" timestamp(3) with time zone,
  	"link" varchar,
  	"logo_id" integer,
  	"consent_confirmed" boolean,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "pages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"slug" varchar,
  	"published_slug" varchar,
  	"kicker" varchar,
  	"introduction" varchar,
  	"when_empty_title" varchar,
  	"when_empty_text" varchar,
  	"main_film_id" integer,
  	"main_film_stream_url" varchar,
  	"main_film_poster_id" integer,
  	"main_film_title" varchar,
  	"layout" jsonb,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"seo_image_id" integer,
  	"seo_canonical" varchar,
  	"seo_noindex" boolean,
  	"saved_by" numeric,
  	"saved_from" varchar,
  	"prepared" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone,
  	"_status" "enum_pages_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "_pages_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar,
  	"version_slug" varchar,
  	"version_published_slug" varchar,
  	"version_kicker" varchar,
  	"version_introduction" varchar,
  	"version_when_empty_title" varchar,
  	"version_when_empty_text" varchar,
  	"version_main_film_id" integer,
  	"version_main_film_stream_url" varchar,
  	"version_main_film_poster_id" integer,
  	"version_main_film_title" varchar,
  	"version_layout" jsonb,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"version_seo_image_id" integer,
  	"version_seo_canonical" varchar,
  	"version_seo_noindex" boolean,
  	"version_saved_by" numeric,
  	"version_saved_from" varchar,
  	"version_prepared" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version_deleted_at" timestamp(3) with time zone,
  	"version__status" "enum__pages_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "policies" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"slug" varchar,
  	"published_slug" varchar,
  	"last_reviewed" timestamp(3) with time zone,
  	"summary" varchar,
  	"body" jsonb,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"seo_image_id" integer,
  	"seo_canonical" varchar,
  	"seo_noindex" boolean,
  	"saved_by" numeric,
  	"saved_from" varchar,
  	"prepared" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone,
  	"_status" "enum_policies_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "_policies_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar,
  	"version_slug" varchar,
  	"version_published_slug" varchar,
  	"version_last_reviewed" timestamp(3) with time zone,
  	"version_summary" varchar,
  	"version_body" jsonb,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"version_seo_image_id" integer,
  	"version_seo_canonical" varchar,
  	"version_seo_noindex" boolean,
  	"version_saved_by" numeric,
  	"version_saved_from" varchar,
  	"version_prepared" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version_deleted_at" timestamp(3) with time zone,
  	"version__status" "enum__policies_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "boutiques_hours_days" (
  	"order" integer NOT NULL,
  	"parent_id" varchar NOT NULL,
  	"value" "enum_boutiques_hours_days",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "boutiques_hours" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"opens" varchar,
  	"closes" varchar
  );
  
  CREATE TABLE "boutiques_exceptions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"date" timestamp(3) with time zone,
  	"closed" boolean,
  	"opens" varchar,
  	"closes" varchar,
  	"note" varchar
  );
  
  CREATE TABLE "boutiques_interior" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "boutiques_exterior" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "boutiques_films" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "boutiques" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"slug" varchar,
  	"published_slug" varchar,
  	"street_address" varchar,
  	"locality" varchar,
  	"region" varchar,
  	"postal_code" varchar,
  	"latitude" numeric,
  	"longitude" numeric,
  	"phone" varchar,
  	"whatsapp" varchar,
  	"email" varchar,
  	"map_url" varchar,
  	"directions_url" varchar,
  	"parking" varchar,
  	"landmarks" varchar,
  	"introduction" varchar,
  	"enquiry_email" varchar,
  	"sort_order" numeric,
  	"layout" jsonb,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"seo_image_id" integer,
  	"seo_canonical" varchar,
  	"seo_noindex" boolean,
  	"saved_by" numeric,
  	"saved_from" varchar,
  	"prepared" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone,
  	"_status" "enum_boutiques_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "boutiques_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "boutiques_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"people_id" integer
  );
  
  CREATE TABLE "_boutiques_v_version_hours_days" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum__boutiques_v_version_hours_days",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "_boutiques_v_version_hours" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"opens" varchar,
  	"closes" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_boutiques_v_version_exceptions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"date" timestamp(3) with time zone,
  	"closed" boolean,
  	"opens" varchar,
  	"closes" varchar,
  	"note" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_boutiques_v_version_interior" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_boutiques_v_version_exterior" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_boutiques_v_version_films" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_boutiques_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_name" varchar,
  	"version_slug" varchar,
  	"version_published_slug" varchar,
  	"version_street_address" varchar,
  	"version_locality" varchar,
  	"version_region" varchar,
  	"version_postal_code" varchar,
  	"version_latitude" numeric,
  	"version_longitude" numeric,
  	"version_phone" varchar,
  	"version_whatsapp" varchar,
  	"version_email" varchar,
  	"version_map_url" varchar,
  	"version_directions_url" varchar,
  	"version_parking" varchar,
  	"version_landmarks" varchar,
  	"version_introduction" varchar,
  	"version_enquiry_email" varchar,
  	"version_sort_order" numeric,
  	"version_layout" jsonb,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"version_seo_image_id" integer,
  	"version_seo_canonical" varchar,
  	"version_seo_noindex" boolean,
  	"version_saved_by" numeric,
  	"version_saved_from" varchar,
  	"version_prepared" varchar,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version_deleted_at" timestamp(3) with time zone,
  	"version__status" "enum__boutiques_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "_boutiques_v_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "_boutiques_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"people_id" integer
  );
  
  CREATE TABLE "people" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"role" varchar NOT NULL,
  	"portrait_id" integer,
  	"biography" varchar,
  	"credentials" varchar,
  	"sort_order" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "timeline" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"year" varchar NOT NULL,
  	"title" varchar NOT NULL,
  	"text" varchar,
  	"media_id" integer,
  	"prepared" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "techniques_photographs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item_id" integer,
  	"caption" varchar,
  	"credit" varchar
  );
  
  CREATE TABLE "techniques" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"explanation" varchar NOT NULL,
  	"film_id" integer,
  	"sort_order" numeric,
  	"prepared" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"deleted_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "media" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"alt" varchar,
  	"provenance" "enum_media_provenance",
  	"source" varchar,
  	"taken_on" timestamp(3) with time zone,
  	"source_original_id" integer,
  	"ai_tool" varchar,
  	"ai_note" varchar,
  	"approved" boolean,
  	"approved_by" varchar,
  	"approved_on" timestamp(3) with time zone,
  	"ready_to_publish" boolean,
  	"withheld" boolean,
  	"original_expires" timestamp(3) with time zone,
  	"poster_id" integer,
  	"captions" varchar,
  	"title" varchar,
  	"caption" varchar,
  	"credit" varchar,
  	"location" varchar,
  	"people_shown" varchar,
  	"consent_paper_id" integer,
  	"album" varchar,
  	"usage_rights" varchar,
  	"rights_expire" timestamp(3) with time zone,
  	"prefix" varchar DEFAULT '',
  	"_objectkey" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric,
  	"sizes_thumb_url" varchar,
  	"sizes_thumb_width" numeric,
  	"sizes_thumb_height" numeric,
  	"sizes_thumb_mime_type" varchar,
  	"sizes_thumb_filesize" numeric,
  	"sizes_thumb_filename" varchar,
  	"sizes_blur_url" varchar,
  	"sizes_blur_width" numeric,
  	"sizes_blur_height" numeric,
  	"sizes_blur_mime_type" varchar,
  	"sizes_blur_filesize" numeric,
  	"sizes_blur_filename" varchar
  );
  
  CREATE TABLE "media_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "media_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pieces_id" integer
  );
  
  CREATE TABLE "documents" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"kind" "enum_documents_kind",
  	"prefix" varchar DEFAULT '',
  	"_objectkey" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric
  );
  
  CREATE TABLE "enquiries" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"phone" varchar NOT NULL,
  	"email" varchar,
  	"phone_typed" varchar,
  	"right_name" varchar,
  	"right_phone" varchar,
  	"doubt" varchar,
  	"boutique_id" integer,
  	"boutique_choice" varchar,
  	"message" varchar,
  	"context" varchar,
  	"piece_id" integer,
  	"page" varchar,
  	"status" "enum_enquiries_status" DEFAULT 'new',
  	"assigned_to_id" integer,
  	"mail" "enum_enquiries_mail",
  	"mailed_to" varchar,
  	"do_not_use" boolean,
  	"goes_on" timestamp(3) with time zone,
  	"marked_on" timestamp(3) with time zone,
  	"notes" varchar,
  	"sender" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "redirects" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"from" varchar NOT NULL,
  	"to" varchar,
  	"permanent" boolean DEFAULT true,
  	"gone" boolean,
  	"note" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "users_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "users" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"role" "enum_users_role" DEFAULT 'contributor' NOT NULL,
  	"strangers_locked_until" timestamp(3) with time zone,
  	"used_passes" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"email" varchar NOT NULL,
  	"reset_password_token" varchar,
  	"reset_password_expiration" timestamp(3) with time zone,
  	"salt" varchar,
  	"hash" varchar,
  	"reset_password_requested_at" timestamp(3) with time zone,
  	"login_attempts" numeric DEFAULT 0,
  	"lock_until" timestamp(3) with time zone
  );
  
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
  
  CREATE TABLE "audit_log" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"at" timestamp(3) with time zone,
  	"user_id" integer,
  	"user_email" varchar,
  	"action" varchar,
  	"area" varchar,
  	"document" varchar,
  	"title" varchar,
  	"once" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "problems" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"page" varchar,
  	"example" varchar,
  	"times" numeric,
  	"first_at" timestamp(3) with time zone,
  	"last_at" timestamp(3) with time zone,
  	"kind" varchar,
  	"message" varchar,
  	"key" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "leftovers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"path" varchar NOT NULL,
  	"library" "enum_leftovers_library" NOT NULL,
  	"tries" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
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
  
  CREATE TABLE "payload_kv" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"data" jsonb NOT NULL
  );
  
  CREATE TABLE "payload_jobs_log" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"executed_at" timestamp(3) with time zone NOT NULL,
  	"completed_at" timestamp(3) with time zone NOT NULL,
  	"task_slug" "enum_payload_jobs_log_task_slug" NOT NULL,
  	"task_i_d" varchar NOT NULL,
  	"input" jsonb,
  	"output" jsonb,
  	"state" "enum_payload_jobs_log_state" NOT NULL,
  	"error" jsonb
  );
  
  CREATE TABLE "payload_jobs" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"input" jsonb,
  	"completed_at" timestamp(3) with time zone,
  	"total_tried" numeric DEFAULT 0,
  	"has_error" boolean DEFAULT false,
  	"error" jsonb,
  	"task_slug" "enum_payload_jobs_task_slug",
  	"queue" varchar DEFAULT 'default',
  	"wait_until" timestamp(3) with time zone,
  	"processing" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"global_slug" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"pieces_id" integer,
  	"collections_id" integer,
  	"journal_id" integer,
  	"faqs_id" integer,
  	"authors_id" integer,
  	"bridal_stories_id" integer,
  	"case_studies_id" integer,
  	"testimonials_id" integer,
  	"pages_id" integer,
  	"policies_id" integer,
  	"boutiques_id" integer,
  	"people_id" integer,
  	"timeline_id" integer,
  	"techniques_id" integer,
  	"media_id" integer,
  	"documents_id" integer,
  	"enquiries_id" integer,
  	"redirects_id" integer,
  	"users_id" integer,
  	"audit_log_id" integer,
  	"problems_id" integer,
  	"leftovers_id" integer,
  	"orders_id" integer,
  	"order_events_id" integer,
  	"complaints_id" integer
  );
  
  CREATE TABLE "payload_preferences" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar,
  	"value" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_preferences_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"users_id" integer
  );
  
  CREATE TABLE "payload_migrations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"batch" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "home_parts" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"part" "enum_home_parts_part" NOT NULL,
  	"label" varchar NOT NULL,
  	"link" varchar NOT NULL,
  	"caption" varchar,
  	"x" numeric,
  	"y" numeric
  );
  
  CREATE TABLE "home" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"kicker" varchar DEFAULT 'A bespoke diamond jewellery house in Kochi and Calicut, established in 2006.',
  	"headline" varchar DEFAULT 'Celebrated craftsmanship.' NOT NULL,
  	"signature_piece_id" integer,
  	"signature_drawing_id" integer,
  	"prompt_title" varchar DEFAULT 'Choose a part of the necklace.',
  	"prompt_text" varchar DEFAULT 'Each one opens a different part of the house.',
  	"layout" jsonb,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"seo_image_id" integer,
  	"seo_canonical" varchar,
  	"seo_noindex" boolean,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "_home_v_version_parts" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"part" "enum__home_v_version_parts_part" NOT NULL,
  	"label" varchar NOT NULL,
  	"link" varchar NOT NULL,
  	"caption" varchar,
  	"x" numeric,
  	"y" numeric,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_home_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"version_kicker" varchar DEFAULT 'A bespoke diamond jewellery house in Kochi and Calicut, established in 2006.',
  	"version_headline" varchar DEFAULT 'Celebrated craftsmanship.' NOT NULL,
  	"version_signature_piece_id" integer,
  	"version_signature_drawing_id" integer,
  	"version_prompt_title" varchar DEFAULT 'Choose a part of the necklace.',
  	"version_prompt_text" varchar DEFAULT 'Each one opens a different part of the house.',
  	"version_layout" jsonb,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"version_seo_image_id" integer,
  	"version_seo_canonical" varchar,
  	"version_seo_noindex" boolean,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "gold_rate" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"held_rate22" numeric,
  	"held_date" timestamp(3) with time zone,
  	"held_reason" varchar,
  	"apply_held" boolean,
  	"rate22" numeric,
  	"rate18" numeric,
  	"rate24" numeric,
  	"sure" boolean,
  	"sure18" boolean,
  	"rate_date" timestamp(3) with time zone,
  	"session" varchar,
  	"read_at" timestamp(3) with time zone,
  	"automatic" boolean DEFAULT true,
  	"own18" boolean,
  	"keep_days" numeric DEFAULT 3,
  	"warn_to" varchar,
  	"problem" varchar,
  	"held_session" varchar,
  	"seen22" numeric,
  	"warned" varchar,
  	"overruled" varchar,
  	"own18_for" numeric,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "navigation_menu_children" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"link" varchar NOT NULL
  );
  
  CREATE TABLE "navigation_menu" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"link" varchar NOT NULL,
  	"description" varchar,
  	"featured_media_id" integer
  );
  
  CREATE TABLE "navigation_footer" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"link" varchar NOT NULL
  );
  
  CREATE TABLE "navigation" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"primary_action_label" varchar DEFAULT 'Request a consultation',
  	"home_label" varchar DEFAULT 'Home',
  	"back_home_label" varchar DEFAULT 'Back to the home page',
  	"end_of_story_title" varchar DEFAULT 'Start with a conversation.',
  	"end_of_story_button" varchar DEFAULT 'Request a bridal consultation',
  	"end_of_story_text" varchar DEFAULT 'The ceremony, the tradition, what will be worn with it.',
  	"end_of_commission_title" varchar DEFAULT 'Start with a conversation.',
  	"end_of_commission_button" varchar,
  	"end_of_commission_text" varchar DEFAULT 'Bring a sketch, a photograph, an old piece, or only an idea.',
  	"end_of_boutique_title" varchar DEFAULT 'Visit, or ask first.',
  	"end_of_boutique_button" varchar,
  	"end_of_boutique_text" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "site_settings_social" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"network" varchar NOT NULL,
  	"url" varchar NOT NULL
  );
  
  CREATE TABLE "site_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar DEFAULT 'Kirthi Diamond Jewellery' NOT NULL,
  	"short_name" varchar DEFAULT 'Kirthi',
  	"logo_id" integer,
  	"whatsapp" varchar,
  	"email" varchar DEFAULT 'info@kirthidiamonds.com',
  	"complaints_name" varchar,
  	"complaints_title" varchar,
  	"complaints_phone" varchar,
  	"complaints_landline" varchar,
  	"complaints_email" varchar,
  	"complaints_nodal_officer" varchar,
  	"default_title" varchar DEFAULT 'Kirthi Diamond Jewellery',
  	"default_description" varchar,
  	"default_image_id" integer,
  	"ai_crawlers" boolean DEFAULT true,
  	"ai_training" boolean DEFAULT true,
  	"analytics_id" varchar,
  	"google_verification" varchar,
  	"bing_verification" varchar,
  	"second_step" "enum_site_settings_second_step" DEFAULT 'nobody' NOT NULL,
  	"record_months" numeric,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "site_settings_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "facts_lead_times" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"item" varchar NOT NULL,
  	"duration" varchar NOT NULL,
  	"condition" varchar
  );
  
  CREATE TABLE "facts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"founded_year" varchar DEFAULT '2006',
  	"family_trade_year" varchar DEFAULT '1975',
  	"pricing_basis" varchar DEFAULT 'The certified diamonds and the weight of gold, plus making charges.',
  	"gst_percent" numeric DEFAULT 3,
  	"id_threshold" numeric DEFAULT 200000,
  	"history" varchar DEFAULT 'Dealing in diamonds since 1975, first as diamond cutters, and in jewellery since 2006.',
  	"answer_time" varchar,
  	"order_terms" varchar DEFAULT 'The price includes GST and insured delivery within India. You can cancel without charge until we pack the piece. You can also return it if you change your mind: tell us within 7 days of delivery. Trying it on is fine; it must not have been worn beyond that, and its certificate, if it has one, comes back with it. We have it collected at an address in India, insured, at our cost, or you bring it to a boutique, and we refund what you paid. If it is faulty, not as described, or later than promised, you choose: we repair it, replace it if we can, or take it back and refund you in full. Exchange, buy-back and a guarantee are part of your order only if we write them into it. Your rights when a piece is faulty do not depend on that.',
  	"made_to_order_terms" varchar DEFAULT 'The price includes GST and insured delivery within India. This piece is made for you. You can cancel it without charge until we write to you that work has begun, at the earliest 24 hours after your payment. From then on you can no longer cancel or return it because you change your mind. If it is faulty, not what we agreed, or later than the promised date, you choose: we repair it, replace it if we can, or take it back and refund you in full. If we have to wait for your answer about the size or your PAN, we write to you with a new date. Exchange, buy-back and a guarantee are part of your order only if we write them into it. Your rights when a piece is faulty do not depend on that.',
  	"certification" varchar,
  	"hallmark" varchar,
  	"exchange_policy_name" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "announcements_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar NOT NULL,
  	"link" varchar,
  	"from" timestamp(3) with time zone,
  	"until" timestamp(3) with time zone,
  	"hidden" boolean
  );
  
  CREATE TABLE "announcements" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "banned_vocabulary_terms" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"term" varchar NOT NULL,
  	"use_instead" varchar
  );
  
  CREATE TABLE "banned_vocabulary" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "verification" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"checked_at" timestamp(3) with time zone,
  	"target" varchar,
  	"passed" numeric,
  	"failed" numeric,
  	"waiting" numeric,
  	"unfinished" boolean,
  	"found" varchar,
  	"report_url" varchar,
  	"mail_to" varchar,
  	"every_night" boolean,
  	"told" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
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
  	"enquiry_months" numeric,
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
  	"version_enquiry_months" numeric,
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
  
  ALTER TABLE "pieces_images" ADD CONSTRAINT "pieces_images_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pieces_images" ADD CONSTRAINT "pieces_images_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pieces_spin" ADD CONSTRAINT "pieces_spin_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pieces_spin" ADD CONSTRAINT "pieces_spin_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pieces_stones" ADD CONSTRAINT "pieces_stones_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pieces" ADD CONSTRAINT "pieces_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pieces" ADD CONSTRAINT "pieces_film_id_media_id_fk" FOREIGN KEY ("film_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pieces" ADD CONSTRAINT "pieces_certificate_file_id_documents_id_fk" FOREIGN KEY ("certificate_file_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pieces" ADD CONSTRAINT "pieces_lies_at_id_boutiques_id_fk" FOREIGN KEY ("lies_at_id") REFERENCES "public"."boutiques"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pieces" ADD CONSTRAINT "pieces_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pieces_rels" ADD CONSTRAINT "pieces_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pieces_rels" ADD CONSTRAINT "pieces_rels_pieces_fk" FOREIGN KEY ("pieces_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pieces_rels" ADD CONSTRAINT "pieces_rels_bridal_stories_fk" FOREIGN KEY ("bridal_stories_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_version_images" ADD CONSTRAINT "_pieces_v_version_images_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pieces_v_version_images" ADD CONSTRAINT "_pieces_v_version_images_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pieces_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_version_spin" ADD CONSTRAINT "_pieces_v_version_spin_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pieces_v_version_spin" ADD CONSTRAINT "_pieces_v_version_spin_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pieces_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_version_stones" ADD CONSTRAINT "_pieces_v_version_stones_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pieces_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v" ADD CONSTRAINT "_pieces_v_parent_id_pieces_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."pieces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pieces_v" ADD CONSTRAINT "_pieces_v_version_collection_id_collections_id_fk" FOREIGN KEY ("version_collection_id") REFERENCES "public"."collections"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pieces_v" ADD CONSTRAINT "_pieces_v_version_film_id_media_id_fk" FOREIGN KEY ("version_film_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pieces_v" ADD CONSTRAINT "_pieces_v_version_certificate_file_id_documents_id_fk" FOREIGN KEY ("version_certificate_file_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pieces_v" ADD CONSTRAINT "_pieces_v_version_lies_at_id_boutiques_id_fk" FOREIGN KEY ("version_lies_at_id") REFERENCES "public"."boutiques"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pieces_v" ADD CONSTRAINT "_pieces_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pieces_v_rels" ADD CONSTRAINT "_pieces_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_pieces_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_rels" ADD CONSTRAINT "_pieces_v_rels_pieces_fk" FOREIGN KEY ("pieces_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pieces_v_rels" ADD CONSTRAINT "_pieces_v_rels_bridal_stories_fk" FOREIGN KEY ("bridal_stories_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "collections_films" ADD CONSTRAINT "collections_films_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "collections_films" ADD CONSTRAINT "collections_films_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "collections" ADD CONSTRAINT "collections_hero_id_media_id_fk" FOREIGN KEY ("hero_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "collections" ADD CONSTRAINT "collections_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "collections_rels" ADD CONSTRAINT "collections_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "collections_rels" ADD CONSTRAINT "collections_rels_pieces_fk" FOREIGN KEY ("pieces_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_collections_v_version_films" ADD CONSTRAINT "_collections_v_version_films_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_collections_v_version_films" ADD CONSTRAINT "_collections_v_version_films_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_collections_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_collections_v" ADD CONSTRAINT "_collections_v_parent_id_collections_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."collections"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_collections_v" ADD CONSTRAINT "_collections_v_version_hero_id_media_id_fk" FOREIGN KEY ("version_hero_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_collections_v" ADD CONSTRAINT "_collections_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_collections_v_rels" ADD CONSTRAINT "_collections_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_collections_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_collections_v_rels" ADD CONSTRAINT "_collections_v_rels_pieces_fk" FOREIGN KEY ("pieces_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_films" ADD CONSTRAINT "journal_films_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "journal_films" ADD CONSTRAINT "journal_films_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_takeaways" ADD CONSTRAINT "journal_takeaways_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_sources" ADD CONSTRAINT "journal_sources_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal" ADD CONSTRAINT "journal_cover_id_media_id_fk" FOREIGN KEY ("cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "journal" ADD CONSTRAINT "journal_author_id_authors_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."authors"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "journal" ADD CONSTRAINT "journal_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "journal_texts" ADD CONSTRAINT "journal_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_rels" ADD CONSTRAINT "journal_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_rels" ADD CONSTRAINT "journal_rels_faqs_fk" FOREIGN KEY ("faqs_id") REFERENCES "public"."faqs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_rels" ADD CONSTRAINT "journal_rels_pieces_fk" FOREIGN KEY ("pieces_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "journal_rels" ADD CONSTRAINT "journal_rels_journal_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_version_films" ADD CONSTRAINT "_journal_v_version_films_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_journal_v_version_films" ADD CONSTRAINT "_journal_v_version_films_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_journal_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_version_takeaways" ADD CONSTRAINT "_journal_v_version_takeaways_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_journal_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_version_sources" ADD CONSTRAINT "_journal_v_version_sources_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_journal_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v" ADD CONSTRAINT "_journal_v_parent_id_journal_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."journal"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_journal_v" ADD CONSTRAINT "_journal_v_version_cover_id_media_id_fk" FOREIGN KEY ("version_cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_journal_v" ADD CONSTRAINT "_journal_v_version_author_id_authors_id_fk" FOREIGN KEY ("version_author_id") REFERENCES "public"."authors"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_journal_v" ADD CONSTRAINT "_journal_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_journal_v_texts" ADD CONSTRAINT "_journal_v_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_journal_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_rels" ADD CONSTRAINT "_journal_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_journal_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_rels" ADD CONSTRAINT "_journal_v_rels_faqs_fk" FOREIGN KEY ("faqs_id") REFERENCES "public"."faqs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_rels" ADD CONSTRAINT "_journal_v_rels_pieces_fk" FOREIGN KEY ("pieces_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_journal_v_rels" ADD CONSTRAINT "_journal_v_rels_journal_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_faqs_v" ADD CONSTRAINT "_faqs_v_parent_id_faqs_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."faqs"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "authors" ADD CONSTRAINT "authors_portrait_id_media_id_fk" FOREIGN KEY ("portrait_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bridal_stories_gallery" ADD CONSTRAINT "bridal_stories_gallery_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bridal_stories_gallery" ADD CONSTRAINT "bridal_stories_gallery_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_films" ADD CONSTRAINT "bridal_stories_films_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bridal_stories_films" ADD CONSTRAINT "bridal_stories_films_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_sketches" ADD CONSTRAINT "bridal_stories_sketches_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bridal_stories_sketches" ADD CONSTRAINT "bridal_stories_sketches_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_pieces_described" ADD CONSTRAINT "bridal_stories_pieces_described_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bridal_stories_pieces_described" ADD CONSTRAINT "bridal_stories_pieces_described_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_credits" ADD CONSTRAINT "bridal_stories_credits_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories" ADD CONSTRAINT "bridal_stories_consent_document_id_documents_id_fk" FOREIGN KEY ("consent_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bridal_stories" ADD CONSTRAINT "bridal_stories_hero_id_media_id_fk" FOREIGN KEY ("hero_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bridal_stories" ADD CONSTRAINT "bridal_stories_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bridal_stories_rels" ADD CONSTRAINT "bridal_stories_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bridal_stories_rels" ADD CONSTRAINT "bridal_stories_rels_pieces_fk" FOREIGN KEY ("pieces_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_version_gallery" ADD CONSTRAINT "_bridal_stories_v_version_gallery_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_version_gallery" ADD CONSTRAINT "_bridal_stories_v_version_gallery_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bridal_stories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_version_films" ADD CONSTRAINT "_bridal_stories_v_version_films_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_version_films" ADD CONSTRAINT "_bridal_stories_v_version_films_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bridal_stories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_version_sketches" ADD CONSTRAINT "_bridal_stories_v_version_sketches_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_version_sketches" ADD CONSTRAINT "_bridal_stories_v_version_sketches_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bridal_stories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_version_pieces_described" ADD CONSTRAINT "_bridal_stories_v_version_pieces_described_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_version_pieces_described" ADD CONSTRAINT "_bridal_stories_v_version_pieces_described_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bridal_stories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_version_credits" ADD CONSTRAINT "_bridal_stories_v_version_credits_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_bridal_stories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v" ADD CONSTRAINT "_bridal_stories_v_parent_id_bridal_stories_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."bridal_stories"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v" ADD CONSTRAINT "_bridal_stories_v_version_consent_document_id_documents_id_fk" FOREIGN KEY ("version_consent_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v" ADD CONSTRAINT "_bridal_stories_v_version_hero_id_media_id_fk" FOREIGN KEY ("version_hero_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v" ADD CONSTRAINT "_bridal_stories_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_rels" ADD CONSTRAINT "_bridal_stories_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_bridal_stories_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_bridal_stories_v_rels" ADD CONSTRAINT "_bridal_stories_v_rels_pieces_fk" FOREIGN KEY ("pieces_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_sketches" ADD CONSTRAINT "case_studies_sketches_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "case_studies_sketches" ADD CONSTRAINT "case_studies_sketches_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_cad" ADD CONSTRAINT "case_studies_cad_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "case_studies_cad" ADD CONSTRAINT "case_studies_cad_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_making" ADD CONSTRAINT "case_studies_making_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "case_studies_making" ADD CONSTRAINT "case_studies_making_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies_finished" ADD CONSTRAINT "case_studies_finished_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "case_studies_finished" ADD CONSTRAINT "case_studies_finished_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "case_studies" ADD CONSTRAINT "case_studies_consent_document_id_documents_id_fk" FOREIGN KEY ("consent_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "case_studies" ADD CONSTRAINT "case_studies_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_case_studies_v_version_sketches" ADD CONSTRAINT "_case_studies_v_version_sketches_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_case_studies_v_version_sketches" ADD CONSTRAINT "_case_studies_v_version_sketches_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_case_studies_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v_version_cad" ADD CONSTRAINT "_case_studies_v_version_cad_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_case_studies_v_version_cad" ADD CONSTRAINT "_case_studies_v_version_cad_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_case_studies_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v_version_making" ADD CONSTRAINT "_case_studies_v_version_making_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_case_studies_v_version_making" ADD CONSTRAINT "_case_studies_v_version_making_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_case_studies_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v_version_finished" ADD CONSTRAINT "_case_studies_v_version_finished_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_case_studies_v_version_finished" ADD CONSTRAINT "_case_studies_v_version_finished_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_case_studies_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_case_studies_v" ADD CONSTRAINT "_case_studies_v_parent_id_case_studies_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."case_studies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_case_studies_v" ADD CONSTRAINT "_case_studies_v_version_consent_document_id_documents_id_fk" FOREIGN KEY ("version_consent_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_case_studies_v" ADD CONSTRAINT "_case_studies_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "testimonials" ADD CONSTRAINT "testimonials_logo_id_media_id_fk" FOREIGN KEY ("logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages" ADD CONSTRAINT "pages_main_film_id_media_id_fk" FOREIGN KEY ("main_film_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages" ADD CONSTRAINT "pages_main_film_poster_id_media_id_fk" FOREIGN KEY ("main_film_poster_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages" ADD CONSTRAINT "pages_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_parent_id_pages_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."pages"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_main_film_id_media_id_fk" FOREIGN KEY ("version_main_film_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_main_film_poster_id_media_id_fk" FOREIGN KEY ("version_main_film_poster_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "policies" ADD CONSTRAINT "policies_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_policies_v" ADD CONSTRAINT "_policies_v_parent_id_policies_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_policies_v" ADD CONSTRAINT "_policies_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "boutiques_hours_days" ADD CONSTRAINT "boutiques_hours_days_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."boutiques_hours"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_hours" ADD CONSTRAINT "boutiques_hours_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_exceptions" ADD CONSTRAINT "boutiques_exceptions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_interior" ADD CONSTRAINT "boutiques_interior_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "boutiques_interior" ADD CONSTRAINT "boutiques_interior_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_exterior" ADD CONSTRAINT "boutiques_exterior_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "boutiques_exterior" ADD CONSTRAINT "boutiques_exterior_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_films" ADD CONSTRAINT "boutiques_films_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "boutiques_films" ADD CONSTRAINT "boutiques_films_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques" ADD CONSTRAINT "boutiques_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "boutiques_texts" ADD CONSTRAINT "boutiques_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_rels" ADD CONSTRAINT "boutiques_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "boutiques_rels" ADD CONSTRAINT "boutiques_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_version_hours_days" ADD CONSTRAINT "_boutiques_v_version_hours_days_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_boutiques_v_version_hours"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_version_hours" ADD CONSTRAINT "_boutiques_v_version_hours_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_boutiques_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_version_exceptions" ADD CONSTRAINT "_boutiques_v_version_exceptions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_boutiques_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_version_interior" ADD CONSTRAINT "_boutiques_v_version_interior_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_boutiques_v_version_interior" ADD CONSTRAINT "_boutiques_v_version_interior_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_boutiques_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_version_exterior" ADD CONSTRAINT "_boutiques_v_version_exterior_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_boutiques_v_version_exterior" ADD CONSTRAINT "_boutiques_v_version_exterior_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_boutiques_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_version_films" ADD CONSTRAINT "_boutiques_v_version_films_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_boutiques_v_version_films" ADD CONSTRAINT "_boutiques_v_version_films_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_boutiques_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v" ADD CONSTRAINT "_boutiques_v_parent_id_boutiques_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."boutiques"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_boutiques_v" ADD CONSTRAINT "_boutiques_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_boutiques_v_texts" ADD CONSTRAINT "_boutiques_v_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_boutiques_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_rels" ADD CONSTRAINT "_boutiques_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_boutiques_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_boutiques_v_rels" ADD CONSTRAINT "_boutiques_v_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "people" ADD CONSTRAINT "people_portrait_id_media_id_fk" FOREIGN KEY ("portrait_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "timeline" ADD CONSTRAINT "timeline_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "techniques_photographs" ADD CONSTRAINT "techniques_photographs_item_id_media_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "techniques_photographs" ADD CONSTRAINT "techniques_photographs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "techniques" ADD CONSTRAINT "techniques_film_id_media_id_fk" FOREIGN KEY ("film_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "media" ADD CONSTRAINT "media_source_original_id_media_id_fk" FOREIGN KEY ("source_original_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "media" ADD CONSTRAINT "media_poster_id_media_id_fk" FOREIGN KEY ("poster_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "media" ADD CONSTRAINT "media_consent_paper_id_documents_id_fk" FOREIGN KEY ("consent_paper_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "media_texts" ADD CONSTRAINT "media_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "media_rels" ADD CONSTRAINT "media_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "media_rels" ADD CONSTRAINT "media_rels_pieces_fk" FOREIGN KEY ("pieces_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_boutique_id_boutiques_id_fk" FOREIGN KEY ("boutique_id") REFERENCES "public"."boutiques"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_piece_id_pieces_id_fk" FOREIGN KEY ("piece_id") REFERENCES "public"."pieces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_assigned_to_id_users_id_fk" FOREIGN KEY ("assigned_to_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "users_sessions" ADD CONSTRAINT "users_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_came_from_id_orders_id_fk" FOREIGN KEY ("came_from_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_piece_id_pieces_id_fk" FOREIGN KEY ("piece_id") REFERENCES "public"."pieces"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_collect_at_id_boutiques_id_fk" FOREIGN KEY ("collect_at_id") REFERENCES "public"."boutiques"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_handler_id_users_id_fk" FOREIGN KEY ("handler_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "orders" ADD CONSTRAINT "orders_handler_at_id_boutiques_id_fk" FOREIGN KEY ("handler_at_id") REFERENCES "public"."boutiques"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "order_events" ADD CONSTRAINT "order_events_complaint_id_complaints_id_fk" FOREIGN KEY ("complaint_id") REFERENCES "public"."complaints"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "order_events" ADD CONSTRAINT "order_events_by_id_users_id_fk" FOREIGN KEY ("by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "complaints" ADD CONSTRAINT "complaints_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_jobs_log" ADD CONSTRAINT "payload_jobs_log_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."payload_jobs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_locked_documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_pieces_fk" FOREIGN KEY ("pieces_id") REFERENCES "public"."pieces"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_collections_fk" FOREIGN KEY ("collections_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_journal_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journal"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_faqs_fk" FOREIGN KEY ("faqs_id") REFERENCES "public"."faqs"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_authors_fk" FOREIGN KEY ("authors_id") REFERENCES "public"."authors"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_bridal_stories_fk" FOREIGN KEY ("bridal_stories_id") REFERENCES "public"."bridal_stories"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_case_studies_fk" FOREIGN KEY ("case_studies_id") REFERENCES "public"."case_studies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_testimonials_fk" FOREIGN KEY ("testimonials_id") REFERENCES "public"."testimonials"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_pages_fk" FOREIGN KEY ("pages_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_policies_fk" FOREIGN KEY ("policies_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_boutiques_fk" FOREIGN KEY ("boutiques_id") REFERENCES "public"."boutiques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_people_fk" FOREIGN KEY ("people_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_timeline_fk" FOREIGN KEY ("timeline_id") REFERENCES "public"."timeline"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_techniques_fk" FOREIGN KEY ("techniques_id") REFERENCES "public"."techniques"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_documents_fk" FOREIGN KEY ("documents_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_enquiries_fk" FOREIGN KEY ("enquiries_id") REFERENCES "public"."enquiries"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_redirects_fk" FOREIGN KEY ("redirects_id") REFERENCES "public"."redirects"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_audit_log_fk" FOREIGN KEY ("audit_log_id") REFERENCES "public"."audit_log"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_problems_fk" FOREIGN KEY ("problems_id") REFERENCES "public"."problems"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_leftovers_fk" FOREIGN KEY ("leftovers_id") REFERENCES "public"."leftovers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_orders_fk" FOREIGN KEY ("orders_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_order_events_fk" FOREIGN KEY ("order_events_id") REFERENCES "public"."order_events"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_complaints_fk" FOREIGN KEY ("complaints_id") REFERENCES "public"."complaints"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home_parts" ADD CONSTRAINT "home_parts_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."home"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "home" ADD CONSTRAINT "home_signature_piece_id_media_id_fk" FOREIGN KEY ("signature_piece_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "home" ADD CONSTRAINT "home_signature_drawing_id_media_id_fk" FOREIGN KEY ("signature_drawing_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "home" ADD CONSTRAINT "home_seo_image_id_media_id_fk" FOREIGN KEY ("seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_home_v_version_parts" ADD CONSTRAINT "_home_v_version_parts_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_home_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_home_v" ADD CONSTRAINT "_home_v_version_signature_piece_id_media_id_fk" FOREIGN KEY ("version_signature_piece_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_home_v" ADD CONSTRAINT "_home_v_version_signature_drawing_id_media_id_fk" FOREIGN KEY ("version_signature_drawing_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_home_v" ADD CONSTRAINT "_home_v_version_seo_image_id_media_id_fk" FOREIGN KEY ("version_seo_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "navigation_menu_children" ADD CONSTRAINT "navigation_menu_children_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."navigation_menu"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "navigation_menu" ADD CONSTRAINT "navigation_menu_featured_media_id_media_id_fk" FOREIGN KEY ("featured_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "navigation_menu" ADD CONSTRAINT "navigation_menu_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."navigation"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "navigation_footer" ADD CONSTRAINT "navigation_footer_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."navigation"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_social" ADD CONSTRAINT "site_settings_social_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_logo_id_media_id_fk" FOREIGN KEY ("logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_default_image_id_media_id_fk" FOREIGN KEY ("default_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "site_settings_texts" ADD CONSTRAINT "site_settings_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "facts_lead_times" ADD CONSTRAINT "facts_lead_times_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."facts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "announcements_items" ADD CONSTRAINT "announcements_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."announcements"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "banned_vocabulary_terms" ADD CONSTRAINT "banned_vocabulary_terms_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."banned_vocabulary"("id") ON DELETE cascade ON UPDATE no action;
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
  CREATE INDEX "pieces_images_order_idx" ON "pieces_images" USING btree ("_order");
  CREATE INDEX "pieces_images_parent_id_idx" ON "pieces_images" USING btree ("_parent_id");
  CREATE INDEX "pieces_images_image_idx" ON "pieces_images" USING btree ("image_id");
  CREATE INDEX "pieces_spin_order_idx" ON "pieces_spin" USING btree ("_order");
  CREATE INDEX "pieces_spin_parent_id_idx" ON "pieces_spin" USING btree ("_parent_id");
  CREATE INDEX "pieces_spin_item_idx" ON "pieces_spin" USING btree ("item_id");
  CREATE INDEX "pieces_stones_order_idx" ON "pieces_stones" USING btree ("_order");
  CREATE INDEX "pieces_stones_parent_id_idx" ON "pieces_stones" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "pieces_slug_idx" ON "pieces" USING btree ("slug");
  CREATE INDEX "pieces_collection_idx" ON "pieces" USING btree ("collection_id");
  CREATE INDEX "pieces_film_idx" ON "pieces" USING btree ("film_id");
  CREATE INDEX "pieces_certificate_file_idx" ON "pieces" USING btree ("certificate_file_id");
  CREATE INDEX "pieces_lies_at_idx" ON "pieces" USING btree ("lies_at_id");
  CREATE INDEX "pieces_seo_seo_image_idx" ON "pieces" USING btree ("seo_image_id");
  CREATE INDEX "pieces_updated_at_idx" ON "pieces" USING btree ("updated_at");
  CREATE INDEX "pieces_created_at_idx" ON "pieces" USING btree ("created_at");
  CREATE INDEX "pieces_deleted_at_idx" ON "pieces" USING btree ("deleted_at");
  CREATE INDEX "pieces__status_idx" ON "pieces" USING btree ("_status");
  CREATE INDEX "pieces_rels_order_idx" ON "pieces_rels" USING btree ("order");
  CREATE INDEX "pieces_rels_parent_idx" ON "pieces_rels" USING btree ("parent_id");
  CREATE INDEX "pieces_rels_path_idx" ON "pieces_rels" USING btree ("path");
  CREATE INDEX "pieces_rels_pieces_id_idx" ON "pieces_rels" USING btree ("pieces_id");
  CREATE INDEX "pieces_rels_bridal_stories_id_idx" ON "pieces_rels" USING btree ("bridal_stories_id");
  CREATE INDEX "_pieces_v_version_images_order_idx" ON "_pieces_v_version_images" USING btree ("_order");
  CREATE INDEX "_pieces_v_version_images_parent_id_idx" ON "_pieces_v_version_images" USING btree ("_parent_id");
  CREATE INDEX "_pieces_v_version_images_image_idx" ON "_pieces_v_version_images" USING btree ("image_id");
  CREATE INDEX "_pieces_v_version_spin_order_idx" ON "_pieces_v_version_spin" USING btree ("_order");
  CREATE INDEX "_pieces_v_version_spin_parent_id_idx" ON "_pieces_v_version_spin" USING btree ("_parent_id");
  CREATE INDEX "_pieces_v_version_spin_item_idx" ON "_pieces_v_version_spin" USING btree ("item_id");
  CREATE INDEX "_pieces_v_version_stones_order_idx" ON "_pieces_v_version_stones" USING btree ("_order");
  CREATE INDEX "_pieces_v_version_stones_parent_id_idx" ON "_pieces_v_version_stones" USING btree ("_parent_id");
  CREATE INDEX "_pieces_v_parent_idx" ON "_pieces_v" USING btree ("parent_id");
  CREATE INDEX "_pieces_v_version_version_slug_idx" ON "_pieces_v" USING btree ("version_slug");
  CREATE INDEX "_pieces_v_version_version_collection_idx" ON "_pieces_v" USING btree ("version_collection_id");
  CREATE INDEX "_pieces_v_version_version_film_idx" ON "_pieces_v" USING btree ("version_film_id");
  CREATE INDEX "_pieces_v_version_version_certificate_file_idx" ON "_pieces_v" USING btree ("version_certificate_file_id");
  CREATE INDEX "_pieces_v_version_version_lies_at_idx" ON "_pieces_v" USING btree ("version_lies_at_id");
  CREATE INDEX "_pieces_v_version_seo_version_seo_image_idx" ON "_pieces_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_pieces_v_version_version_updated_at_idx" ON "_pieces_v" USING btree ("version_updated_at");
  CREATE INDEX "_pieces_v_version_version_created_at_idx" ON "_pieces_v" USING btree ("version_created_at");
  CREATE INDEX "_pieces_v_version_version_deleted_at_idx" ON "_pieces_v" USING btree ("version_deleted_at");
  CREATE INDEX "_pieces_v_version_version__status_idx" ON "_pieces_v" USING btree ("version__status");
  CREATE INDEX "_pieces_v_created_at_idx" ON "_pieces_v" USING btree ("created_at");
  CREATE INDEX "_pieces_v_updated_at_idx" ON "_pieces_v" USING btree ("updated_at");
  CREATE INDEX "_pieces_v_latest_idx" ON "_pieces_v" USING btree ("latest");
  CREATE INDEX "_pieces_v_autosave_idx" ON "_pieces_v" USING btree ("autosave");
  CREATE INDEX "_pieces_v_rels_order_idx" ON "_pieces_v_rels" USING btree ("order");
  CREATE INDEX "_pieces_v_rels_parent_idx" ON "_pieces_v_rels" USING btree ("parent_id");
  CREATE INDEX "_pieces_v_rels_path_idx" ON "_pieces_v_rels" USING btree ("path");
  CREATE INDEX "_pieces_v_rels_pieces_id_idx" ON "_pieces_v_rels" USING btree ("pieces_id");
  CREATE INDEX "_pieces_v_rels_bridal_stories_id_idx" ON "_pieces_v_rels" USING btree ("bridal_stories_id");
  CREATE INDEX "collections_films_order_idx" ON "collections_films" USING btree ("_order");
  CREATE INDEX "collections_films_parent_id_idx" ON "collections_films" USING btree ("_parent_id");
  CREATE INDEX "collections_films_item_idx" ON "collections_films" USING btree ("item_id");
  CREATE UNIQUE INDEX "collections_slug_idx" ON "collections" USING btree ("slug");
  CREATE INDEX "collections_hero_idx" ON "collections" USING btree ("hero_id");
  CREATE INDEX "collections_seo_seo_image_idx" ON "collections" USING btree ("seo_image_id");
  CREATE INDEX "collections_updated_at_idx" ON "collections" USING btree ("updated_at");
  CREATE INDEX "collections_created_at_idx" ON "collections" USING btree ("created_at");
  CREATE INDEX "collections_deleted_at_idx" ON "collections" USING btree ("deleted_at");
  CREATE INDEX "collections__status_idx" ON "collections" USING btree ("_status");
  CREATE INDEX "collections_rels_order_idx" ON "collections_rels" USING btree ("order");
  CREATE INDEX "collections_rels_parent_idx" ON "collections_rels" USING btree ("parent_id");
  CREATE INDEX "collections_rels_path_idx" ON "collections_rels" USING btree ("path");
  CREATE INDEX "collections_rels_pieces_id_idx" ON "collections_rels" USING btree ("pieces_id");
  CREATE INDEX "_collections_v_version_films_order_idx" ON "_collections_v_version_films" USING btree ("_order");
  CREATE INDEX "_collections_v_version_films_parent_id_idx" ON "_collections_v_version_films" USING btree ("_parent_id");
  CREATE INDEX "_collections_v_version_films_item_idx" ON "_collections_v_version_films" USING btree ("item_id");
  CREATE INDEX "_collections_v_parent_idx" ON "_collections_v" USING btree ("parent_id");
  CREATE INDEX "_collections_v_version_version_slug_idx" ON "_collections_v" USING btree ("version_slug");
  CREATE INDEX "_collections_v_version_version_hero_idx" ON "_collections_v" USING btree ("version_hero_id");
  CREATE INDEX "_collections_v_version_seo_version_seo_image_idx" ON "_collections_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_collections_v_version_version_updated_at_idx" ON "_collections_v" USING btree ("version_updated_at");
  CREATE INDEX "_collections_v_version_version_created_at_idx" ON "_collections_v" USING btree ("version_created_at");
  CREATE INDEX "_collections_v_version_version_deleted_at_idx" ON "_collections_v" USING btree ("version_deleted_at");
  CREATE INDEX "_collections_v_version_version__status_idx" ON "_collections_v" USING btree ("version__status");
  CREATE INDEX "_collections_v_created_at_idx" ON "_collections_v" USING btree ("created_at");
  CREATE INDEX "_collections_v_updated_at_idx" ON "_collections_v" USING btree ("updated_at");
  CREATE INDEX "_collections_v_latest_idx" ON "_collections_v" USING btree ("latest");
  CREATE INDEX "_collections_v_autosave_idx" ON "_collections_v" USING btree ("autosave");
  CREATE INDEX "_collections_v_rels_order_idx" ON "_collections_v_rels" USING btree ("order");
  CREATE INDEX "_collections_v_rels_parent_idx" ON "_collections_v_rels" USING btree ("parent_id");
  CREATE INDEX "_collections_v_rels_path_idx" ON "_collections_v_rels" USING btree ("path");
  CREATE INDEX "_collections_v_rels_pieces_id_idx" ON "_collections_v_rels" USING btree ("pieces_id");
  CREATE INDEX "journal_films_order_idx" ON "journal_films" USING btree ("_order");
  CREATE INDEX "journal_films_parent_id_idx" ON "journal_films" USING btree ("_parent_id");
  CREATE INDEX "journal_films_item_idx" ON "journal_films" USING btree ("item_id");
  CREATE INDEX "journal_takeaways_order_idx" ON "journal_takeaways" USING btree ("_order");
  CREATE INDEX "journal_takeaways_parent_id_idx" ON "journal_takeaways" USING btree ("_parent_id");
  CREATE INDEX "journal_sources_order_idx" ON "journal_sources" USING btree ("_order");
  CREATE INDEX "journal_sources_parent_id_idx" ON "journal_sources" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "journal_slug_idx" ON "journal" USING btree ("slug");
  CREATE INDEX "journal_cover_idx" ON "journal" USING btree ("cover_id");
  CREATE INDEX "journal_author_idx" ON "journal" USING btree ("author_id");
  CREATE INDEX "journal_seo_seo_image_idx" ON "journal" USING btree ("seo_image_id");
  CREATE INDEX "journal_updated_at_idx" ON "journal" USING btree ("updated_at");
  CREATE INDEX "journal_created_at_idx" ON "journal" USING btree ("created_at");
  CREATE INDEX "journal_deleted_at_idx" ON "journal" USING btree ("deleted_at");
  CREATE INDEX "journal__status_idx" ON "journal" USING btree ("_status");
  CREATE INDEX "journal_texts_order_parent" ON "journal_texts" USING btree ("order","parent_id");
  CREATE INDEX "journal_rels_order_idx" ON "journal_rels" USING btree ("order");
  CREATE INDEX "journal_rels_parent_idx" ON "journal_rels" USING btree ("parent_id");
  CREATE INDEX "journal_rels_path_idx" ON "journal_rels" USING btree ("path");
  CREATE INDEX "journal_rels_faqs_id_idx" ON "journal_rels" USING btree ("faqs_id");
  CREATE INDEX "journal_rels_pieces_id_idx" ON "journal_rels" USING btree ("pieces_id");
  CREATE INDEX "journal_rels_journal_id_idx" ON "journal_rels" USING btree ("journal_id");
  CREATE INDEX "_journal_v_version_films_order_idx" ON "_journal_v_version_films" USING btree ("_order");
  CREATE INDEX "_journal_v_version_films_parent_id_idx" ON "_journal_v_version_films" USING btree ("_parent_id");
  CREATE INDEX "_journal_v_version_films_item_idx" ON "_journal_v_version_films" USING btree ("item_id");
  CREATE INDEX "_journal_v_version_takeaways_order_idx" ON "_journal_v_version_takeaways" USING btree ("_order");
  CREATE INDEX "_journal_v_version_takeaways_parent_id_idx" ON "_journal_v_version_takeaways" USING btree ("_parent_id");
  CREATE INDEX "_journal_v_version_sources_order_idx" ON "_journal_v_version_sources" USING btree ("_order");
  CREATE INDEX "_journal_v_version_sources_parent_id_idx" ON "_journal_v_version_sources" USING btree ("_parent_id");
  CREATE INDEX "_journal_v_parent_idx" ON "_journal_v" USING btree ("parent_id");
  CREATE INDEX "_journal_v_version_version_slug_idx" ON "_journal_v" USING btree ("version_slug");
  CREATE INDEX "_journal_v_version_version_cover_idx" ON "_journal_v" USING btree ("version_cover_id");
  CREATE INDEX "_journal_v_version_version_author_idx" ON "_journal_v" USING btree ("version_author_id");
  CREATE INDEX "_journal_v_version_seo_version_seo_image_idx" ON "_journal_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_journal_v_version_version_updated_at_idx" ON "_journal_v" USING btree ("version_updated_at");
  CREATE INDEX "_journal_v_version_version_created_at_idx" ON "_journal_v" USING btree ("version_created_at");
  CREATE INDEX "_journal_v_version_version_deleted_at_idx" ON "_journal_v" USING btree ("version_deleted_at");
  CREATE INDEX "_journal_v_version_version__status_idx" ON "_journal_v" USING btree ("version__status");
  CREATE INDEX "_journal_v_created_at_idx" ON "_journal_v" USING btree ("created_at");
  CREATE INDEX "_journal_v_updated_at_idx" ON "_journal_v" USING btree ("updated_at");
  CREATE INDEX "_journal_v_latest_idx" ON "_journal_v" USING btree ("latest");
  CREATE INDEX "_journal_v_autosave_idx" ON "_journal_v" USING btree ("autosave");
  CREATE INDEX "_journal_v_texts_order_parent" ON "_journal_v_texts" USING btree ("order","parent_id");
  CREATE INDEX "_journal_v_rels_order_idx" ON "_journal_v_rels" USING btree ("order");
  CREATE INDEX "_journal_v_rels_parent_idx" ON "_journal_v_rels" USING btree ("parent_id");
  CREATE INDEX "_journal_v_rels_path_idx" ON "_journal_v_rels" USING btree ("path");
  CREATE INDEX "_journal_v_rels_faqs_id_idx" ON "_journal_v_rels" USING btree ("faqs_id");
  CREATE INDEX "_journal_v_rels_pieces_id_idx" ON "_journal_v_rels" USING btree ("pieces_id");
  CREATE INDEX "_journal_v_rels_journal_id_idx" ON "_journal_v_rels" USING btree ("journal_id");
  CREATE INDEX "faqs_updated_at_idx" ON "faqs" USING btree ("updated_at");
  CREATE INDEX "faqs_created_at_idx" ON "faqs" USING btree ("created_at");
  CREATE INDEX "faqs_deleted_at_idx" ON "faqs" USING btree ("deleted_at");
  CREATE INDEX "faqs__status_idx" ON "faqs" USING btree ("_status");
  CREATE INDEX "_faqs_v_parent_idx" ON "_faqs_v" USING btree ("parent_id");
  CREATE INDEX "_faqs_v_version_version_updated_at_idx" ON "_faqs_v" USING btree ("version_updated_at");
  CREATE INDEX "_faqs_v_version_version_created_at_idx" ON "_faqs_v" USING btree ("version_created_at");
  CREATE INDEX "_faqs_v_version_version_deleted_at_idx" ON "_faqs_v" USING btree ("version_deleted_at");
  CREATE INDEX "_faqs_v_version_version__status_idx" ON "_faqs_v" USING btree ("version__status");
  CREATE INDEX "_faqs_v_created_at_idx" ON "_faqs_v" USING btree ("created_at");
  CREATE INDEX "_faqs_v_updated_at_idx" ON "_faqs_v" USING btree ("updated_at");
  CREATE INDEX "_faqs_v_latest_idx" ON "_faqs_v" USING btree ("latest");
  CREATE INDEX "_faqs_v_autosave_idx" ON "_faqs_v" USING btree ("autosave");
  CREATE INDEX "authors_portrait_idx" ON "authors" USING btree ("portrait_id");
  CREATE INDEX "authors_updated_at_idx" ON "authors" USING btree ("updated_at");
  CREATE INDEX "authors_created_at_idx" ON "authors" USING btree ("created_at");
  CREATE INDEX "authors_deleted_at_idx" ON "authors" USING btree ("deleted_at");
  CREATE INDEX "bridal_stories_gallery_order_idx" ON "bridal_stories_gallery" USING btree ("_order");
  CREATE INDEX "bridal_stories_gallery_parent_id_idx" ON "bridal_stories_gallery" USING btree ("_parent_id");
  CREATE INDEX "bridal_stories_gallery_item_idx" ON "bridal_stories_gallery" USING btree ("item_id");
  CREATE INDEX "bridal_stories_films_order_idx" ON "bridal_stories_films" USING btree ("_order");
  CREATE INDEX "bridal_stories_films_parent_id_idx" ON "bridal_stories_films" USING btree ("_parent_id");
  CREATE INDEX "bridal_stories_films_item_idx" ON "bridal_stories_films" USING btree ("item_id");
  CREATE INDEX "bridal_stories_sketches_order_idx" ON "bridal_stories_sketches" USING btree ("_order");
  CREATE INDEX "bridal_stories_sketches_parent_id_idx" ON "bridal_stories_sketches" USING btree ("_parent_id");
  CREATE INDEX "bridal_stories_sketches_item_idx" ON "bridal_stories_sketches" USING btree ("item_id");
  CREATE INDEX "bridal_stories_pieces_described_order_idx" ON "bridal_stories_pieces_described" USING btree ("_order");
  CREATE INDEX "bridal_stories_pieces_described_parent_id_idx" ON "bridal_stories_pieces_described" USING btree ("_parent_id");
  CREATE INDEX "bridal_stories_pieces_described_image_idx" ON "bridal_stories_pieces_described" USING btree ("image_id");
  CREATE INDEX "bridal_stories_credits_order_idx" ON "bridal_stories_credits" USING btree ("_order");
  CREATE INDEX "bridal_stories_credits_parent_id_idx" ON "bridal_stories_credits" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "bridal_stories_slug_idx" ON "bridal_stories" USING btree ("slug");
  CREATE INDEX "bridal_stories_consent_consent_document_idx" ON "bridal_stories" USING btree ("consent_document_id");
  CREATE INDEX "bridal_stories_hero_idx" ON "bridal_stories" USING btree ("hero_id");
  CREATE INDEX "bridal_stories_seo_seo_image_idx" ON "bridal_stories" USING btree ("seo_image_id");
  CREATE INDEX "bridal_stories_updated_at_idx" ON "bridal_stories" USING btree ("updated_at");
  CREATE INDEX "bridal_stories_created_at_idx" ON "bridal_stories" USING btree ("created_at");
  CREATE INDEX "bridal_stories_deleted_at_idx" ON "bridal_stories" USING btree ("deleted_at");
  CREATE INDEX "bridal_stories__status_idx" ON "bridal_stories" USING btree ("_status");
  CREATE INDEX "bridal_stories_rels_order_idx" ON "bridal_stories_rels" USING btree ("order");
  CREATE INDEX "bridal_stories_rels_parent_idx" ON "bridal_stories_rels" USING btree ("parent_id");
  CREATE INDEX "bridal_stories_rels_path_idx" ON "bridal_stories_rels" USING btree ("path");
  CREATE INDEX "bridal_stories_rels_pieces_id_idx" ON "bridal_stories_rels" USING btree ("pieces_id");
  CREATE INDEX "_bridal_stories_v_version_gallery_order_idx" ON "_bridal_stories_v_version_gallery" USING btree ("_order");
  CREATE INDEX "_bridal_stories_v_version_gallery_parent_id_idx" ON "_bridal_stories_v_version_gallery" USING btree ("_parent_id");
  CREATE INDEX "_bridal_stories_v_version_gallery_item_idx" ON "_bridal_stories_v_version_gallery" USING btree ("item_id");
  CREATE INDEX "_bridal_stories_v_version_films_order_idx" ON "_bridal_stories_v_version_films" USING btree ("_order");
  CREATE INDEX "_bridal_stories_v_version_films_parent_id_idx" ON "_bridal_stories_v_version_films" USING btree ("_parent_id");
  CREATE INDEX "_bridal_stories_v_version_films_item_idx" ON "_bridal_stories_v_version_films" USING btree ("item_id");
  CREATE INDEX "_bridal_stories_v_version_sketches_order_idx" ON "_bridal_stories_v_version_sketches" USING btree ("_order");
  CREATE INDEX "_bridal_stories_v_version_sketches_parent_id_idx" ON "_bridal_stories_v_version_sketches" USING btree ("_parent_id");
  CREATE INDEX "_bridal_stories_v_version_sketches_item_idx" ON "_bridal_stories_v_version_sketches" USING btree ("item_id");
  CREATE INDEX "_bridal_stories_v_version_pieces_described_order_idx" ON "_bridal_stories_v_version_pieces_described" USING btree ("_order");
  CREATE INDEX "_bridal_stories_v_version_pieces_described_parent_id_idx" ON "_bridal_stories_v_version_pieces_described" USING btree ("_parent_id");
  CREATE INDEX "_bridal_stories_v_version_pieces_described_image_idx" ON "_bridal_stories_v_version_pieces_described" USING btree ("image_id");
  CREATE INDEX "_bridal_stories_v_version_credits_order_idx" ON "_bridal_stories_v_version_credits" USING btree ("_order");
  CREATE INDEX "_bridal_stories_v_version_credits_parent_id_idx" ON "_bridal_stories_v_version_credits" USING btree ("_parent_id");
  CREATE INDEX "_bridal_stories_v_parent_idx" ON "_bridal_stories_v" USING btree ("parent_id");
  CREATE INDEX "_bridal_stories_v_version_version_slug_idx" ON "_bridal_stories_v" USING btree ("version_slug");
  CREATE INDEX "_bridal_stories_v_version_consent_version_consent_docume_idx" ON "_bridal_stories_v" USING btree ("version_consent_document_id");
  CREATE INDEX "_bridal_stories_v_version_version_hero_idx" ON "_bridal_stories_v" USING btree ("version_hero_id");
  CREATE INDEX "_bridal_stories_v_version_seo_version_seo_image_idx" ON "_bridal_stories_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_bridal_stories_v_version_version_updated_at_idx" ON "_bridal_stories_v" USING btree ("version_updated_at");
  CREATE INDEX "_bridal_stories_v_version_version_created_at_idx" ON "_bridal_stories_v" USING btree ("version_created_at");
  CREATE INDEX "_bridal_stories_v_version_version_deleted_at_idx" ON "_bridal_stories_v" USING btree ("version_deleted_at");
  CREATE INDEX "_bridal_stories_v_version_version__status_idx" ON "_bridal_stories_v" USING btree ("version__status");
  CREATE INDEX "_bridal_stories_v_created_at_idx" ON "_bridal_stories_v" USING btree ("created_at");
  CREATE INDEX "_bridal_stories_v_updated_at_idx" ON "_bridal_stories_v" USING btree ("updated_at");
  CREATE INDEX "_bridal_stories_v_latest_idx" ON "_bridal_stories_v" USING btree ("latest");
  CREATE INDEX "_bridal_stories_v_autosave_idx" ON "_bridal_stories_v" USING btree ("autosave");
  CREATE INDEX "_bridal_stories_v_rels_order_idx" ON "_bridal_stories_v_rels" USING btree ("order");
  CREATE INDEX "_bridal_stories_v_rels_parent_idx" ON "_bridal_stories_v_rels" USING btree ("parent_id");
  CREATE INDEX "_bridal_stories_v_rels_path_idx" ON "_bridal_stories_v_rels" USING btree ("path");
  CREATE INDEX "_bridal_stories_v_rels_pieces_id_idx" ON "_bridal_stories_v_rels" USING btree ("pieces_id");
  CREATE INDEX "case_studies_sketches_order_idx" ON "case_studies_sketches" USING btree ("_order");
  CREATE INDEX "case_studies_sketches_parent_id_idx" ON "case_studies_sketches" USING btree ("_parent_id");
  CREATE INDEX "case_studies_sketches_item_idx" ON "case_studies_sketches" USING btree ("item_id");
  CREATE INDEX "case_studies_cad_order_idx" ON "case_studies_cad" USING btree ("_order");
  CREATE INDEX "case_studies_cad_parent_id_idx" ON "case_studies_cad" USING btree ("_parent_id");
  CREATE INDEX "case_studies_cad_item_idx" ON "case_studies_cad" USING btree ("item_id");
  CREATE INDEX "case_studies_making_order_idx" ON "case_studies_making" USING btree ("_order");
  CREATE INDEX "case_studies_making_parent_id_idx" ON "case_studies_making" USING btree ("_parent_id");
  CREATE INDEX "case_studies_making_media_idx" ON "case_studies_making" USING btree ("media_id");
  CREATE INDEX "case_studies_finished_order_idx" ON "case_studies_finished" USING btree ("_order");
  CREATE INDEX "case_studies_finished_parent_id_idx" ON "case_studies_finished" USING btree ("_parent_id");
  CREATE INDEX "case_studies_finished_item_idx" ON "case_studies_finished" USING btree ("item_id");
  CREATE UNIQUE INDEX "case_studies_slug_idx" ON "case_studies" USING btree ("slug");
  CREATE INDEX "case_studies_consent_consent_document_idx" ON "case_studies" USING btree ("consent_document_id");
  CREATE INDEX "case_studies_seo_seo_image_idx" ON "case_studies" USING btree ("seo_image_id");
  CREATE INDEX "case_studies_updated_at_idx" ON "case_studies" USING btree ("updated_at");
  CREATE INDEX "case_studies_created_at_idx" ON "case_studies" USING btree ("created_at");
  CREATE INDEX "case_studies_deleted_at_idx" ON "case_studies" USING btree ("deleted_at");
  CREATE INDEX "case_studies__status_idx" ON "case_studies" USING btree ("_status");
  CREATE INDEX "_case_studies_v_version_sketches_order_idx" ON "_case_studies_v_version_sketches" USING btree ("_order");
  CREATE INDEX "_case_studies_v_version_sketches_parent_id_idx" ON "_case_studies_v_version_sketches" USING btree ("_parent_id");
  CREATE INDEX "_case_studies_v_version_sketches_item_idx" ON "_case_studies_v_version_sketches" USING btree ("item_id");
  CREATE INDEX "_case_studies_v_version_cad_order_idx" ON "_case_studies_v_version_cad" USING btree ("_order");
  CREATE INDEX "_case_studies_v_version_cad_parent_id_idx" ON "_case_studies_v_version_cad" USING btree ("_parent_id");
  CREATE INDEX "_case_studies_v_version_cad_item_idx" ON "_case_studies_v_version_cad" USING btree ("item_id");
  CREATE INDEX "_case_studies_v_version_making_order_idx" ON "_case_studies_v_version_making" USING btree ("_order");
  CREATE INDEX "_case_studies_v_version_making_parent_id_idx" ON "_case_studies_v_version_making" USING btree ("_parent_id");
  CREATE INDEX "_case_studies_v_version_making_media_idx" ON "_case_studies_v_version_making" USING btree ("media_id");
  CREATE INDEX "_case_studies_v_version_finished_order_idx" ON "_case_studies_v_version_finished" USING btree ("_order");
  CREATE INDEX "_case_studies_v_version_finished_parent_id_idx" ON "_case_studies_v_version_finished" USING btree ("_parent_id");
  CREATE INDEX "_case_studies_v_version_finished_item_idx" ON "_case_studies_v_version_finished" USING btree ("item_id");
  CREATE INDEX "_case_studies_v_parent_idx" ON "_case_studies_v" USING btree ("parent_id");
  CREATE INDEX "_case_studies_v_version_version_slug_idx" ON "_case_studies_v" USING btree ("version_slug");
  CREATE INDEX "_case_studies_v_version_consent_version_consent_document_idx" ON "_case_studies_v" USING btree ("version_consent_document_id");
  CREATE INDEX "_case_studies_v_version_seo_version_seo_image_idx" ON "_case_studies_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_case_studies_v_version_version_updated_at_idx" ON "_case_studies_v" USING btree ("version_updated_at");
  CREATE INDEX "_case_studies_v_version_version_created_at_idx" ON "_case_studies_v" USING btree ("version_created_at");
  CREATE INDEX "_case_studies_v_version_version_deleted_at_idx" ON "_case_studies_v" USING btree ("version_deleted_at");
  CREATE INDEX "_case_studies_v_version_version__status_idx" ON "_case_studies_v" USING btree ("version__status");
  CREATE INDEX "_case_studies_v_created_at_idx" ON "_case_studies_v" USING btree ("created_at");
  CREATE INDEX "_case_studies_v_updated_at_idx" ON "_case_studies_v" USING btree ("updated_at");
  CREATE INDEX "_case_studies_v_latest_idx" ON "_case_studies_v" USING btree ("latest");
  CREATE INDEX "_case_studies_v_autosave_idx" ON "_case_studies_v" USING btree ("autosave");
  CREATE INDEX "testimonials_logo_idx" ON "testimonials" USING btree ("logo_id");
  CREATE INDEX "testimonials_updated_at_idx" ON "testimonials" USING btree ("updated_at");
  CREATE INDEX "testimonials_created_at_idx" ON "testimonials" USING btree ("created_at");
  CREATE INDEX "testimonials_deleted_at_idx" ON "testimonials" USING btree ("deleted_at");
  CREATE UNIQUE INDEX "pages_slug_idx" ON "pages" USING btree ("slug");
  CREATE INDEX "pages_main_film_idx" ON "pages" USING btree ("main_film_id");
  CREATE INDEX "pages_main_film_poster_idx" ON "pages" USING btree ("main_film_poster_id");
  CREATE INDEX "pages_seo_seo_image_idx" ON "pages" USING btree ("seo_image_id");
  CREATE INDEX "pages_updated_at_idx" ON "pages" USING btree ("updated_at");
  CREATE INDEX "pages_created_at_idx" ON "pages" USING btree ("created_at");
  CREATE INDEX "pages_deleted_at_idx" ON "pages" USING btree ("deleted_at");
  CREATE INDEX "pages__status_idx" ON "pages" USING btree ("_status");
  CREATE INDEX "_pages_v_parent_idx" ON "_pages_v" USING btree ("parent_id");
  CREATE INDEX "_pages_v_version_version_slug_idx" ON "_pages_v" USING btree ("version_slug");
  CREATE INDEX "_pages_v_version_version_main_film_idx" ON "_pages_v" USING btree ("version_main_film_id");
  CREATE INDEX "_pages_v_version_version_main_film_poster_idx" ON "_pages_v" USING btree ("version_main_film_poster_id");
  CREATE INDEX "_pages_v_version_seo_version_seo_image_idx" ON "_pages_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_pages_v_version_version_updated_at_idx" ON "_pages_v" USING btree ("version_updated_at");
  CREATE INDEX "_pages_v_version_version_created_at_idx" ON "_pages_v" USING btree ("version_created_at");
  CREATE INDEX "_pages_v_version_version_deleted_at_idx" ON "_pages_v" USING btree ("version_deleted_at");
  CREATE INDEX "_pages_v_version_version__status_idx" ON "_pages_v" USING btree ("version__status");
  CREATE INDEX "_pages_v_created_at_idx" ON "_pages_v" USING btree ("created_at");
  CREATE INDEX "_pages_v_updated_at_idx" ON "_pages_v" USING btree ("updated_at");
  CREATE INDEX "_pages_v_latest_idx" ON "_pages_v" USING btree ("latest");
  CREATE INDEX "_pages_v_autosave_idx" ON "_pages_v" USING btree ("autosave");
  CREATE UNIQUE INDEX "policies_slug_idx" ON "policies" USING btree ("slug");
  CREATE INDEX "policies_seo_seo_image_idx" ON "policies" USING btree ("seo_image_id");
  CREATE INDEX "policies_updated_at_idx" ON "policies" USING btree ("updated_at");
  CREATE INDEX "policies_created_at_idx" ON "policies" USING btree ("created_at");
  CREATE INDEX "policies_deleted_at_idx" ON "policies" USING btree ("deleted_at");
  CREATE INDEX "policies__status_idx" ON "policies" USING btree ("_status");
  CREATE INDEX "_policies_v_parent_idx" ON "_policies_v" USING btree ("parent_id");
  CREATE INDEX "_policies_v_version_version_slug_idx" ON "_policies_v" USING btree ("version_slug");
  CREATE INDEX "_policies_v_version_seo_version_seo_image_idx" ON "_policies_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_policies_v_version_version_updated_at_idx" ON "_policies_v" USING btree ("version_updated_at");
  CREATE INDEX "_policies_v_version_version_created_at_idx" ON "_policies_v" USING btree ("version_created_at");
  CREATE INDEX "_policies_v_version_version_deleted_at_idx" ON "_policies_v" USING btree ("version_deleted_at");
  CREATE INDEX "_policies_v_version_version__status_idx" ON "_policies_v" USING btree ("version__status");
  CREATE INDEX "_policies_v_created_at_idx" ON "_policies_v" USING btree ("created_at");
  CREATE INDEX "_policies_v_updated_at_idx" ON "_policies_v" USING btree ("updated_at");
  CREATE INDEX "_policies_v_latest_idx" ON "_policies_v" USING btree ("latest");
  CREATE INDEX "_policies_v_autosave_idx" ON "_policies_v" USING btree ("autosave");
  CREATE INDEX "boutiques_hours_days_order_idx" ON "boutiques_hours_days" USING btree ("order");
  CREATE INDEX "boutiques_hours_days_parent_idx" ON "boutiques_hours_days" USING btree ("parent_id");
  CREATE INDEX "boutiques_hours_order_idx" ON "boutiques_hours" USING btree ("_order");
  CREATE INDEX "boutiques_hours_parent_id_idx" ON "boutiques_hours" USING btree ("_parent_id");
  CREATE INDEX "boutiques_exceptions_order_idx" ON "boutiques_exceptions" USING btree ("_order");
  CREATE INDEX "boutiques_exceptions_parent_id_idx" ON "boutiques_exceptions" USING btree ("_parent_id");
  CREATE INDEX "boutiques_interior_order_idx" ON "boutiques_interior" USING btree ("_order");
  CREATE INDEX "boutiques_interior_parent_id_idx" ON "boutiques_interior" USING btree ("_parent_id");
  CREATE INDEX "boutiques_interior_item_idx" ON "boutiques_interior" USING btree ("item_id");
  CREATE INDEX "boutiques_exterior_order_idx" ON "boutiques_exterior" USING btree ("_order");
  CREATE INDEX "boutiques_exterior_parent_id_idx" ON "boutiques_exterior" USING btree ("_parent_id");
  CREATE INDEX "boutiques_exterior_item_idx" ON "boutiques_exterior" USING btree ("item_id");
  CREATE INDEX "boutiques_films_order_idx" ON "boutiques_films" USING btree ("_order");
  CREATE INDEX "boutiques_films_parent_id_idx" ON "boutiques_films" USING btree ("_parent_id");
  CREATE INDEX "boutiques_films_item_idx" ON "boutiques_films" USING btree ("item_id");
  CREATE UNIQUE INDEX "boutiques_slug_idx" ON "boutiques" USING btree ("slug");
  CREATE INDEX "boutiques_seo_seo_image_idx" ON "boutiques" USING btree ("seo_image_id");
  CREATE INDEX "boutiques_updated_at_idx" ON "boutiques" USING btree ("updated_at");
  CREATE INDEX "boutiques_created_at_idx" ON "boutiques" USING btree ("created_at");
  CREATE INDEX "boutiques_deleted_at_idx" ON "boutiques" USING btree ("deleted_at");
  CREATE INDEX "boutiques__status_idx" ON "boutiques" USING btree ("_status");
  CREATE INDEX "boutiques_texts_order_parent" ON "boutiques_texts" USING btree ("order","parent_id");
  CREATE INDEX "boutiques_rels_order_idx" ON "boutiques_rels" USING btree ("order");
  CREATE INDEX "boutiques_rels_parent_idx" ON "boutiques_rels" USING btree ("parent_id");
  CREATE INDEX "boutiques_rels_path_idx" ON "boutiques_rels" USING btree ("path");
  CREATE INDEX "boutiques_rels_people_id_idx" ON "boutiques_rels" USING btree ("people_id");
  CREATE INDEX "_boutiques_v_version_hours_days_order_idx" ON "_boutiques_v_version_hours_days" USING btree ("order");
  CREATE INDEX "_boutiques_v_version_hours_days_parent_idx" ON "_boutiques_v_version_hours_days" USING btree ("parent_id");
  CREATE INDEX "_boutiques_v_version_hours_order_idx" ON "_boutiques_v_version_hours" USING btree ("_order");
  CREATE INDEX "_boutiques_v_version_hours_parent_id_idx" ON "_boutiques_v_version_hours" USING btree ("_parent_id");
  CREATE INDEX "_boutiques_v_version_exceptions_order_idx" ON "_boutiques_v_version_exceptions" USING btree ("_order");
  CREATE INDEX "_boutiques_v_version_exceptions_parent_id_idx" ON "_boutiques_v_version_exceptions" USING btree ("_parent_id");
  CREATE INDEX "_boutiques_v_version_interior_order_idx" ON "_boutiques_v_version_interior" USING btree ("_order");
  CREATE INDEX "_boutiques_v_version_interior_parent_id_idx" ON "_boutiques_v_version_interior" USING btree ("_parent_id");
  CREATE INDEX "_boutiques_v_version_interior_item_idx" ON "_boutiques_v_version_interior" USING btree ("item_id");
  CREATE INDEX "_boutiques_v_version_exterior_order_idx" ON "_boutiques_v_version_exterior" USING btree ("_order");
  CREATE INDEX "_boutiques_v_version_exterior_parent_id_idx" ON "_boutiques_v_version_exterior" USING btree ("_parent_id");
  CREATE INDEX "_boutiques_v_version_exterior_item_idx" ON "_boutiques_v_version_exterior" USING btree ("item_id");
  CREATE INDEX "_boutiques_v_version_films_order_idx" ON "_boutiques_v_version_films" USING btree ("_order");
  CREATE INDEX "_boutiques_v_version_films_parent_id_idx" ON "_boutiques_v_version_films" USING btree ("_parent_id");
  CREATE INDEX "_boutiques_v_version_films_item_idx" ON "_boutiques_v_version_films" USING btree ("item_id");
  CREATE INDEX "_boutiques_v_parent_idx" ON "_boutiques_v" USING btree ("parent_id");
  CREATE INDEX "_boutiques_v_version_version_slug_idx" ON "_boutiques_v" USING btree ("version_slug");
  CREATE INDEX "_boutiques_v_version_seo_version_seo_image_idx" ON "_boutiques_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_boutiques_v_version_version_updated_at_idx" ON "_boutiques_v" USING btree ("version_updated_at");
  CREATE INDEX "_boutiques_v_version_version_created_at_idx" ON "_boutiques_v" USING btree ("version_created_at");
  CREATE INDEX "_boutiques_v_version_version_deleted_at_idx" ON "_boutiques_v" USING btree ("version_deleted_at");
  CREATE INDEX "_boutiques_v_version_version__status_idx" ON "_boutiques_v" USING btree ("version__status");
  CREATE INDEX "_boutiques_v_created_at_idx" ON "_boutiques_v" USING btree ("created_at");
  CREATE INDEX "_boutiques_v_updated_at_idx" ON "_boutiques_v" USING btree ("updated_at");
  CREATE INDEX "_boutiques_v_latest_idx" ON "_boutiques_v" USING btree ("latest");
  CREATE INDEX "_boutiques_v_autosave_idx" ON "_boutiques_v" USING btree ("autosave");
  CREATE INDEX "_boutiques_v_texts_order_parent" ON "_boutiques_v_texts" USING btree ("order","parent_id");
  CREATE INDEX "_boutiques_v_rels_order_idx" ON "_boutiques_v_rels" USING btree ("order");
  CREATE INDEX "_boutiques_v_rels_parent_idx" ON "_boutiques_v_rels" USING btree ("parent_id");
  CREATE INDEX "_boutiques_v_rels_path_idx" ON "_boutiques_v_rels" USING btree ("path");
  CREATE INDEX "_boutiques_v_rels_people_id_idx" ON "_boutiques_v_rels" USING btree ("people_id");
  CREATE INDEX "people_portrait_idx" ON "people" USING btree ("portrait_id");
  CREATE INDEX "people_updated_at_idx" ON "people" USING btree ("updated_at");
  CREATE INDEX "people_created_at_idx" ON "people" USING btree ("created_at");
  CREATE INDEX "people_deleted_at_idx" ON "people" USING btree ("deleted_at");
  CREATE INDEX "timeline_media_idx" ON "timeline" USING btree ("media_id");
  CREATE INDEX "timeline_updated_at_idx" ON "timeline" USING btree ("updated_at");
  CREATE INDEX "timeline_created_at_idx" ON "timeline" USING btree ("created_at");
  CREATE INDEX "timeline_deleted_at_idx" ON "timeline" USING btree ("deleted_at");
  CREATE INDEX "techniques_photographs_order_idx" ON "techniques_photographs" USING btree ("_order");
  CREATE INDEX "techniques_photographs_parent_id_idx" ON "techniques_photographs" USING btree ("_parent_id");
  CREATE INDEX "techniques_photographs_item_idx" ON "techniques_photographs" USING btree ("item_id");
  CREATE INDEX "techniques_film_idx" ON "techniques" USING btree ("film_id");
  CREATE INDEX "techniques_updated_at_idx" ON "techniques" USING btree ("updated_at");
  CREATE INDEX "techniques_created_at_idx" ON "techniques" USING btree ("created_at");
  CREATE INDEX "techniques_deleted_at_idx" ON "techniques" USING btree ("deleted_at");
  CREATE INDEX "media_source_original_idx" ON "media" USING btree ("source_original_id");
  CREATE INDEX "media_poster_idx" ON "media" USING btree ("poster_id");
  CREATE INDEX "media_consent_paper_idx" ON "media" USING btree ("consent_paper_id");
  CREATE INDEX "media_album_idx" ON "media" USING btree ("album");
  CREATE INDEX "media_updated_at_idx" ON "media" USING btree ("updated_at");
  CREATE INDEX "media_created_at_idx" ON "media" USING btree ("created_at");
  CREATE UNIQUE INDEX "media_filename_idx" ON "media" USING btree ("filename");
  CREATE INDEX "media_sizes_thumb_sizes_thumb_filename_idx" ON "media" USING btree ("sizes_thumb_filename");
  CREATE INDEX "media_sizes_blur_sizes_blur_filename_idx" ON "media" USING btree ("sizes_blur_filename");
  CREATE INDEX "media_texts_order_parent" ON "media_texts" USING btree ("order","parent_id");
  CREATE INDEX "media_rels_order_idx" ON "media_rels" USING btree ("order");
  CREATE INDEX "media_rels_parent_idx" ON "media_rels" USING btree ("parent_id");
  CREATE INDEX "media_rels_path_idx" ON "media_rels" USING btree ("path");
  CREATE INDEX "media_rels_pieces_id_idx" ON "media_rels" USING btree ("pieces_id");
  CREATE INDEX "documents_updated_at_idx" ON "documents" USING btree ("updated_at");
  CREATE INDEX "documents_created_at_idx" ON "documents" USING btree ("created_at");
  CREATE UNIQUE INDEX "documents_filename_idx" ON "documents" USING btree ("filename");
  CREATE INDEX "enquiries_doubt_idx" ON "enquiries" USING btree ("doubt");
  CREATE INDEX "enquiries_boutique_idx" ON "enquiries" USING btree ("boutique_id");
  CREATE INDEX "enquiries_piece_idx" ON "enquiries" USING btree ("piece_id");
  CREATE INDEX "enquiries_assigned_to_idx" ON "enquiries" USING btree ("assigned_to_id");
  CREATE INDEX "enquiries_mail_idx" ON "enquiries" USING btree ("mail");
  CREATE INDEX "enquiries_do_not_use_idx" ON "enquiries" USING btree ("do_not_use");
  CREATE INDEX "enquiries_sender_idx" ON "enquiries" USING btree ("sender");
  CREATE INDEX "enquiries_updated_at_idx" ON "enquiries" USING btree ("updated_at");
  CREATE INDEX "enquiries_created_at_idx" ON "enquiries" USING btree ("created_at");
  CREATE UNIQUE INDEX "redirects_from_idx" ON "redirects" USING btree ("from");
  CREATE INDEX "redirects_updated_at_idx" ON "redirects" USING btree ("updated_at");
  CREATE INDEX "redirects_created_at_idx" ON "redirects" USING btree ("created_at");
  CREATE INDEX "users_sessions_order_idx" ON "users_sessions" USING btree ("_order");
  CREATE INDEX "users_sessions_parent_id_idx" ON "users_sessions" USING btree ("_parent_id");
  CREATE INDEX "users_updated_at_idx" ON "users" USING btree ("updated_at");
  CREATE INDEX "users_created_at_idx" ON "users" USING btree ("created_at");
  CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");
  CREATE UNIQUE INDEX "second_steps_account_idx" ON "second_steps" USING btree ("account");
  CREATE INDEX "second_steps_updated_at_idx" ON "second_steps" USING btree ("updated_at");
  CREATE INDEX "second_steps_created_at_idx" ON "second_steps" USING btree ("created_at");
  CREATE INDEX "audit_log_user_idx" ON "audit_log" USING btree ("user_id");
  CREATE UNIQUE INDEX "audit_log_once_idx" ON "audit_log" USING btree ("once");
  CREATE INDEX "audit_log_updated_at_idx" ON "audit_log" USING btree ("updated_at");
  CREATE INDEX "audit_log_created_at_idx" ON "audit_log" USING btree ("created_at");
  CREATE INDEX "problems_last_at_idx" ON "problems" USING btree ("last_at");
  CREATE UNIQUE INDEX "problems_key_idx" ON "problems" USING btree ("key");
  CREATE INDEX "problems_updated_at_idx" ON "problems" USING btree ("updated_at");
  CREATE INDEX "problems_created_at_idx" ON "problems" USING btree ("created_at");
  CREATE INDEX "leftovers_path_idx" ON "leftovers" USING btree ("path");
  CREATE INDEX "leftovers_tries_idx" ON "leftovers" USING btree ("tries");
  CREATE INDEX "leftovers_updated_at_idx" ON "leftovers" USING btree ("updated_at");
  CREATE INDEX "leftovers_created_at_idx" ON "leftovers" USING btree ("created_at");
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
  CREATE UNIQUE INDEX "payload_kv_key_idx" ON "payload_kv" USING btree ("key");
  CREATE INDEX "payload_jobs_log_order_idx" ON "payload_jobs_log" USING btree ("_order");
  CREATE INDEX "payload_jobs_log_parent_id_idx" ON "payload_jobs_log" USING btree ("_parent_id");
  CREATE INDEX "payload_jobs_completed_at_idx" ON "payload_jobs" USING btree ("completed_at");
  CREATE INDEX "payload_jobs_total_tried_idx" ON "payload_jobs" USING btree ("total_tried");
  CREATE INDEX "payload_jobs_has_error_idx" ON "payload_jobs" USING btree ("has_error");
  CREATE INDEX "payload_jobs_task_slug_idx" ON "payload_jobs" USING btree ("task_slug");
  CREATE INDEX "payload_jobs_queue_idx" ON "payload_jobs" USING btree ("queue");
  CREATE INDEX "payload_jobs_wait_until_idx" ON "payload_jobs" USING btree ("wait_until");
  CREATE INDEX "payload_jobs_processing_idx" ON "payload_jobs" USING btree ("processing");
  CREATE INDEX "payload_jobs_updated_at_idx" ON "payload_jobs" USING btree ("updated_at");
  CREATE INDEX "payload_jobs_created_at_idx" ON "payload_jobs" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_global_slug_idx" ON "payload_locked_documents" USING btree ("global_slug");
  CREATE INDEX "payload_locked_documents_updated_at_idx" ON "payload_locked_documents" USING btree ("updated_at");
  CREATE INDEX "payload_locked_documents_created_at_idx" ON "payload_locked_documents" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_rels_order_idx" ON "payload_locked_documents_rels" USING btree ("order");
  CREATE INDEX "payload_locked_documents_rels_parent_idx" ON "payload_locked_documents_rels" USING btree ("parent_id");
  CREATE INDEX "payload_locked_documents_rels_path_idx" ON "payload_locked_documents_rels" USING btree ("path");
  CREATE INDEX "payload_locked_documents_rels_pieces_id_idx" ON "payload_locked_documents_rels" USING btree ("pieces_id");
  CREATE INDEX "payload_locked_documents_rels_collections_id_idx" ON "payload_locked_documents_rels" USING btree ("collections_id");
  CREATE INDEX "payload_locked_documents_rels_journal_id_idx" ON "payload_locked_documents_rels" USING btree ("journal_id");
  CREATE INDEX "payload_locked_documents_rels_faqs_id_idx" ON "payload_locked_documents_rels" USING btree ("faqs_id");
  CREATE INDEX "payload_locked_documents_rels_authors_id_idx" ON "payload_locked_documents_rels" USING btree ("authors_id");
  CREATE INDEX "payload_locked_documents_rels_bridal_stories_id_idx" ON "payload_locked_documents_rels" USING btree ("bridal_stories_id");
  CREATE INDEX "payload_locked_documents_rels_case_studies_id_idx" ON "payload_locked_documents_rels" USING btree ("case_studies_id");
  CREATE INDEX "payload_locked_documents_rels_testimonials_id_idx" ON "payload_locked_documents_rels" USING btree ("testimonials_id");
  CREATE INDEX "payload_locked_documents_rels_pages_id_idx" ON "payload_locked_documents_rels" USING btree ("pages_id");
  CREATE INDEX "payload_locked_documents_rels_policies_id_idx" ON "payload_locked_documents_rels" USING btree ("policies_id");
  CREATE INDEX "payload_locked_documents_rels_boutiques_id_idx" ON "payload_locked_documents_rels" USING btree ("boutiques_id");
  CREATE INDEX "payload_locked_documents_rels_people_id_idx" ON "payload_locked_documents_rels" USING btree ("people_id");
  CREATE INDEX "payload_locked_documents_rels_timeline_id_idx" ON "payload_locked_documents_rels" USING btree ("timeline_id");
  CREATE INDEX "payload_locked_documents_rels_techniques_id_idx" ON "payload_locked_documents_rels" USING btree ("techniques_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload_locked_documents_rels" USING btree ("media_id");
  CREATE INDEX "payload_locked_documents_rels_documents_id_idx" ON "payload_locked_documents_rels" USING btree ("documents_id");
  CREATE INDEX "payload_locked_documents_rels_enquiries_id_idx" ON "payload_locked_documents_rels" USING btree ("enquiries_id");
  CREATE INDEX "payload_locked_documents_rels_redirects_id_idx" ON "payload_locked_documents_rels" USING btree ("redirects_id");
  CREATE INDEX "payload_locked_documents_rels_users_id_idx" ON "payload_locked_documents_rels" USING btree ("users_id");
  CREATE INDEX "payload_locked_documents_rels_audit_log_id_idx" ON "payload_locked_documents_rels" USING btree ("audit_log_id");
  CREATE INDEX "payload_locked_documents_rels_problems_id_idx" ON "payload_locked_documents_rels" USING btree ("problems_id");
  CREATE INDEX "payload_locked_documents_rels_leftovers_id_idx" ON "payload_locked_documents_rels" USING btree ("leftovers_id");
  CREATE INDEX "payload_locked_documents_rels_orders_id_idx" ON "payload_locked_documents_rels" USING btree ("orders_id");
  CREATE INDEX "payload_locked_documents_rels_order_events_id_idx" ON "payload_locked_documents_rels" USING btree ("order_events_id");
  CREATE INDEX "payload_locked_documents_rels_complaints_id_idx" ON "payload_locked_documents_rels" USING btree ("complaints_id");
  CREATE INDEX "payload_preferences_key_idx" ON "payload_preferences" USING btree ("key");
  CREATE INDEX "payload_preferences_updated_at_idx" ON "payload_preferences" USING btree ("updated_at");
  CREATE INDEX "payload_preferences_created_at_idx" ON "payload_preferences" USING btree ("created_at");
  CREATE INDEX "payload_preferences_rels_order_idx" ON "payload_preferences_rels" USING btree ("order");
  CREATE INDEX "payload_preferences_rels_parent_idx" ON "payload_preferences_rels" USING btree ("parent_id");
  CREATE INDEX "payload_preferences_rels_path_idx" ON "payload_preferences_rels" USING btree ("path");
  CREATE INDEX "payload_preferences_rels_users_id_idx" ON "payload_preferences_rels" USING btree ("users_id");
  CREATE INDEX "payload_migrations_updated_at_idx" ON "payload_migrations" USING btree ("updated_at");
  CREATE INDEX "payload_migrations_created_at_idx" ON "payload_migrations" USING btree ("created_at");
  CREATE INDEX "home_parts_order_idx" ON "home_parts" USING btree ("_order");
  CREATE INDEX "home_parts_parent_id_idx" ON "home_parts" USING btree ("_parent_id");
  CREATE INDEX "home_signature_piece_idx" ON "home" USING btree ("signature_piece_id");
  CREATE INDEX "home_signature_drawing_idx" ON "home" USING btree ("signature_drawing_id");
  CREATE INDEX "home_seo_seo_image_idx" ON "home" USING btree ("seo_image_id");
  CREATE INDEX "_home_v_version_parts_order_idx" ON "_home_v_version_parts" USING btree ("_order");
  CREATE INDEX "_home_v_version_parts_parent_id_idx" ON "_home_v_version_parts" USING btree ("_parent_id");
  CREATE INDEX "_home_v_version_version_signature_piece_idx" ON "_home_v" USING btree ("version_signature_piece_id");
  CREATE INDEX "_home_v_version_version_signature_drawing_idx" ON "_home_v" USING btree ("version_signature_drawing_id");
  CREATE INDEX "_home_v_version_seo_version_seo_image_idx" ON "_home_v" USING btree ("version_seo_image_id");
  CREATE INDEX "_home_v_created_at_idx" ON "_home_v" USING btree ("created_at");
  CREATE INDEX "_home_v_updated_at_idx" ON "_home_v" USING btree ("updated_at");
  CREATE INDEX "navigation_menu_children_order_idx" ON "navigation_menu_children" USING btree ("_order");
  CREATE INDEX "navigation_menu_children_parent_id_idx" ON "navigation_menu_children" USING btree ("_parent_id");
  CREATE INDEX "navigation_menu_order_idx" ON "navigation_menu" USING btree ("_order");
  CREATE INDEX "navigation_menu_parent_id_idx" ON "navigation_menu" USING btree ("_parent_id");
  CREATE INDEX "navigation_menu_featured_media_idx" ON "navigation_menu" USING btree ("featured_media_id");
  CREATE INDEX "navigation_footer_order_idx" ON "navigation_footer" USING btree ("_order");
  CREATE INDEX "navigation_footer_parent_id_idx" ON "navigation_footer" USING btree ("_parent_id");
  CREATE INDEX "site_settings_social_order_idx" ON "site_settings_social" USING btree ("_order");
  CREATE INDEX "site_settings_social_parent_id_idx" ON "site_settings_social" USING btree ("_parent_id");
  CREATE INDEX "site_settings_logo_idx" ON "site_settings" USING btree ("logo_id");
  CREATE INDEX "site_settings_default_image_idx" ON "site_settings" USING btree ("default_image_id");
  CREATE INDEX "site_settings_texts_order_parent" ON "site_settings_texts" USING btree ("order","parent_id");
  CREATE INDEX "facts_lead_times_order_idx" ON "facts_lead_times" USING btree ("_order");
  CREATE INDEX "facts_lead_times_parent_id_idx" ON "facts_lead_times" USING btree ("_parent_id");
  CREATE INDEX "announcements_items_order_idx" ON "announcements_items" USING btree ("_order");
  CREATE INDEX "announcements_items_parent_id_idx" ON "announcements_items" USING btree ("_parent_id");
  CREATE INDEX "banned_vocabulary_terms_order_idx" ON "banned_vocabulary_terms" USING btree ("_order");
  CREATE INDEX "banned_vocabulary_terms_parent_id_idx" ON "banned_vocabulary_terms" USING btree ("_parent_id");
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
  CREATE INDEX "_selling_v_texts_order_parent" ON "_selling_v_texts" USING btree ("order","parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "pieces_images" CASCADE;
  DROP TABLE "pieces_spin" CASCADE;
  DROP TABLE "pieces_stones" CASCADE;
  DROP TABLE "pieces" CASCADE;
  DROP TABLE "pieces_rels" CASCADE;
  DROP TABLE "_pieces_v_version_images" CASCADE;
  DROP TABLE "_pieces_v_version_spin" CASCADE;
  DROP TABLE "_pieces_v_version_stones" CASCADE;
  DROP TABLE "_pieces_v" CASCADE;
  DROP TABLE "_pieces_v_rels" CASCADE;
  DROP TABLE "collections_films" CASCADE;
  DROP TABLE "collections" CASCADE;
  DROP TABLE "collections_rels" CASCADE;
  DROP TABLE "_collections_v_version_films" CASCADE;
  DROP TABLE "_collections_v" CASCADE;
  DROP TABLE "_collections_v_rels" CASCADE;
  DROP TABLE "journal_films" CASCADE;
  DROP TABLE "journal_takeaways" CASCADE;
  DROP TABLE "journal_sources" CASCADE;
  DROP TABLE "journal" CASCADE;
  DROP TABLE "journal_texts" CASCADE;
  DROP TABLE "journal_rels" CASCADE;
  DROP TABLE "_journal_v_version_films" CASCADE;
  DROP TABLE "_journal_v_version_takeaways" CASCADE;
  DROP TABLE "_journal_v_version_sources" CASCADE;
  DROP TABLE "_journal_v" CASCADE;
  DROP TABLE "_journal_v_texts" CASCADE;
  DROP TABLE "_journal_v_rels" CASCADE;
  DROP TABLE "faqs" CASCADE;
  DROP TABLE "_faqs_v" CASCADE;
  DROP TABLE "authors" CASCADE;
  DROP TABLE "bridal_stories_gallery" CASCADE;
  DROP TABLE "bridal_stories_films" CASCADE;
  DROP TABLE "bridal_stories_sketches" CASCADE;
  DROP TABLE "bridal_stories_pieces_described" CASCADE;
  DROP TABLE "bridal_stories_credits" CASCADE;
  DROP TABLE "bridal_stories" CASCADE;
  DROP TABLE "bridal_stories_rels" CASCADE;
  DROP TABLE "_bridal_stories_v_version_gallery" CASCADE;
  DROP TABLE "_bridal_stories_v_version_films" CASCADE;
  DROP TABLE "_bridal_stories_v_version_sketches" CASCADE;
  DROP TABLE "_bridal_stories_v_version_pieces_described" CASCADE;
  DROP TABLE "_bridal_stories_v_version_credits" CASCADE;
  DROP TABLE "_bridal_stories_v" CASCADE;
  DROP TABLE "_bridal_stories_v_rels" CASCADE;
  DROP TABLE "case_studies_sketches" CASCADE;
  DROP TABLE "case_studies_cad" CASCADE;
  DROP TABLE "case_studies_making" CASCADE;
  DROP TABLE "case_studies_finished" CASCADE;
  DROP TABLE "case_studies" CASCADE;
  DROP TABLE "_case_studies_v_version_sketches" CASCADE;
  DROP TABLE "_case_studies_v_version_cad" CASCADE;
  DROP TABLE "_case_studies_v_version_making" CASCADE;
  DROP TABLE "_case_studies_v_version_finished" CASCADE;
  DROP TABLE "_case_studies_v" CASCADE;
  DROP TABLE "testimonials" CASCADE;
  DROP TABLE "pages" CASCADE;
  DROP TABLE "_pages_v" CASCADE;
  DROP TABLE "policies" CASCADE;
  DROP TABLE "_policies_v" CASCADE;
  DROP TABLE "boutiques_hours_days" CASCADE;
  DROP TABLE "boutiques_hours" CASCADE;
  DROP TABLE "boutiques_exceptions" CASCADE;
  DROP TABLE "boutiques_interior" CASCADE;
  DROP TABLE "boutiques_exterior" CASCADE;
  DROP TABLE "boutiques_films" CASCADE;
  DROP TABLE "boutiques" CASCADE;
  DROP TABLE "boutiques_texts" CASCADE;
  DROP TABLE "boutiques_rels" CASCADE;
  DROP TABLE "_boutiques_v_version_hours_days" CASCADE;
  DROP TABLE "_boutiques_v_version_hours" CASCADE;
  DROP TABLE "_boutiques_v_version_exceptions" CASCADE;
  DROP TABLE "_boutiques_v_version_interior" CASCADE;
  DROP TABLE "_boutiques_v_version_exterior" CASCADE;
  DROP TABLE "_boutiques_v_version_films" CASCADE;
  DROP TABLE "_boutiques_v" CASCADE;
  DROP TABLE "_boutiques_v_texts" CASCADE;
  DROP TABLE "_boutiques_v_rels" CASCADE;
  DROP TABLE "people" CASCADE;
  DROP TABLE "timeline" CASCADE;
  DROP TABLE "techniques_photographs" CASCADE;
  DROP TABLE "techniques" CASCADE;
  DROP TABLE "media" CASCADE;
  DROP TABLE "media_texts" CASCADE;
  DROP TABLE "media_rels" CASCADE;
  DROP TABLE "documents" CASCADE;
  DROP TABLE "enquiries" CASCADE;
  DROP TABLE "redirects" CASCADE;
  DROP TABLE "users_sessions" CASCADE;
  DROP TABLE "users" CASCADE;
  DROP TABLE "second_steps" CASCADE;
  DROP TABLE "audit_log" CASCADE;
  DROP TABLE "problems" CASCADE;
  DROP TABLE "leftovers" CASCADE;
  DROP TABLE "orders" CASCADE;
  DROP TABLE "order_events" CASCADE;
  DROP TABLE "complaints" CASCADE;
  DROP TABLE "payload_kv" CASCADE;
  DROP TABLE "payload_jobs_log" CASCADE;
  DROP TABLE "payload_jobs" CASCADE;
  DROP TABLE "payload_locked_documents" CASCADE;
  DROP TABLE "payload_locked_documents_rels" CASCADE;
  DROP TABLE "payload_preferences" CASCADE;
  DROP TABLE "payload_preferences_rels" CASCADE;
  DROP TABLE "payload_migrations" CASCADE;
  DROP TABLE "home_parts" CASCADE;
  DROP TABLE "home" CASCADE;
  DROP TABLE "_home_v_version_parts" CASCADE;
  DROP TABLE "_home_v" CASCADE;
  DROP TABLE "gold_rate" CASCADE;
  DROP TABLE "navigation_menu_children" CASCADE;
  DROP TABLE "navigation_menu" CASCADE;
  DROP TABLE "navigation_footer" CASCADE;
  DROP TABLE "navigation" CASCADE;
  DROP TABLE "site_settings_social" CASCADE;
  DROP TABLE "site_settings" CASCADE;
  DROP TABLE "site_settings_texts" CASCADE;
  DROP TABLE "facts_lead_times" CASCADE;
  DROP TABLE "facts" CASCADE;
  DROP TABLE "announcements_items" CASCADE;
  DROP TABLE "announcements" CASCADE;
  DROP TABLE "banned_vocabulary_terms" CASCADE;
  DROP TABLE "banned_vocabulary" CASCADE;
  DROP TABLE "verification" CASCADE;
  DROP TABLE "selling" CASCADE;
  DROP TABLE "selling_texts" CASCADE;
  DROP TABLE "_selling_v" CASCADE;
  DROP TABLE "_selling_v_texts" CASCADE;
  DROP TYPE "public"."enum_pieces_images_role";
  DROP TYPE "public"."enum_pieces_stones_origin";
  DROP TYPE "public"."enum_pieces_hallmark_exempt";
  DROP TYPE "public"."enum_pieces_certificate_lab";
  DROP TYPE "public"."enum_pieces_gold_purity";
  DROP TYPE "public"."enum_pieces_selling_mode";
  DROP TYPE "public"."enum_pieces_availability";
  DROP TYPE "public"."enum_pieces_status";
  DROP TYPE "public"."enum__pieces_v_version_images_role";
  DROP TYPE "public"."enum__pieces_v_version_stones_origin";
  DROP TYPE "public"."enum__pieces_v_version_hallmark_exempt";
  DROP TYPE "public"."enum__pieces_v_version_certificate_lab";
  DROP TYPE "public"."enum__pieces_v_version_gold_purity";
  DROP TYPE "public"."enum__pieces_v_version_selling_mode";
  DROP TYPE "public"."enum__pieces_v_version_availability";
  DROP TYPE "public"."enum__pieces_v_version_status";
  DROP TYPE "public"."enum_collections_status";
  DROP TYPE "public"."enum__collections_v_version_status";
  DROP TYPE "public"."enum_journal_status";
  DROP TYPE "public"."enum__journal_v_version_status";
  DROP TYPE "public"."enum_faqs_status";
  DROP TYPE "public"."enum__faqs_v_version_status";
  DROP TYPE "public"."enum_bridal_stories_status";
  DROP TYPE "public"."enum__bridal_stories_v_version_status";
  DROP TYPE "public"."enum_case_studies_status";
  DROP TYPE "public"."enum__case_studies_v_version_status";
  DROP TYPE "public"."enum_testimonials_kind";
  DROP TYPE "public"."enum_pages_status";
  DROP TYPE "public"."enum__pages_v_version_status";
  DROP TYPE "public"."enum_policies_status";
  DROP TYPE "public"."enum__policies_v_version_status";
  DROP TYPE "public"."enum_boutiques_hours_days";
  DROP TYPE "public"."enum_boutiques_status";
  DROP TYPE "public"."enum__boutiques_v_version_hours_days";
  DROP TYPE "public"."enum__boutiques_v_version_status";
  DROP TYPE "public"."enum_media_provenance";
  DROP TYPE "public"."enum_documents_kind";
  DROP TYPE "public"."enum_enquiries_status";
  DROP TYPE "public"."enum_enquiries_mail";
  DROP TYPE "public"."enum_users_role";
  DROP TYPE "public"."enum_leftovers_library";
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
  DROP TYPE "public"."enum_payload_jobs_log_task_slug";
  DROP TYPE "public"."enum_payload_jobs_log_state";
  DROP TYPE "public"."enum_payload_jobs_task_slug";
  DROP TYPE "public"."enum_home_parts_part";
  DROP TYPE "public"."enum__home_v_version_parts_part";
  DROP TYPE "public"."enum_site_settings_second_step";
  DROP TYPE "public"."enum_selling_business_form";
  DROP TYPE "public"."enum__selling_v_version_business_form";`)
}
