CREATE TYPE "public"."document_kind" AS ENUM('LOAN_AGREEMENT', 'INCOME_PROOF', 'OTHER');--> statement-breakpoint
CREATE TABLE "cas_blobs" (
	"cid" varchar(200) PRIMARY KEY NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"content_base64" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "loan_documents" ADD COLUMN "kind" "document_kind" DEFAULT 'OTHER' NOT NULL;--> statement-breakpoint
ALTER TABLE "loan_documents" ADD COLUMN "sha256" varchar(64) NOT NULL;--> statement-breakpoint
ALTER TABLE "loan_documents" ADD COLUMN "storage_backend" varchar(24) DEFAULT 'local-cas' NOT NULL;