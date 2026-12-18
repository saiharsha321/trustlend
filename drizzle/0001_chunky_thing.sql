CREATE TYPE "public"."loan_status" AS ENUM('APPLIED', 'RISK_SCORED', 'APPROVED', 'REJECTED', 'DISBURSED', 'REPAYING', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."repayment_status" AS ENUM('PENDING', 'PAID', 'OVERDUE');--> statement-breakpoint
CREATE TABLE "loan_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"min_amount" integer NOT NULL,
	"max_amount" integer NOT NULL,
	"min_tenure_months" integer NOT NULL,
	"max_tenure_months" integer NOT NULL,
	"annual_rate_bps" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repayments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"loan_id" uuid NOT NULL,
	"installment_no" integer NOT NULL,
	"amount" integer NOT NULL,
	"principal_part" integer DEFAULT 0 NOT NULL,
	"interest_part" integer DEFAULT 0 NOT NULL,
	"status" "repayment_status" DEFAULT 'PENDING' NOT NULL,
	"due_date" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "loans" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
UPDATE "loans" SET "status" = 'APPLIED' WHERE "status" = 'SUBMITTED';--> statement-breakpoint
ALTER TABLE "loans" ALTER COLUMN "status" SET DATA TYPE "public"."loan_status" USING "status"::"public"."loan_status";--> statement-breakpoint
ALTER TABLE "loans" ALTER COLUMN "status" SET DEFAULT 'APPLIED'::"public"."loan_status";--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "product_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "monthly_income" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "existing_emi_debt" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "on_time_repayment_ratio" double precision DEFAULT 0.95 NOT NULL;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "employment_years" double precision DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "prior_defaults" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "risk_score" integer;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "risk_band" varchar(16);--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "risk_explanation" jsonb;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "decision_by" uuid;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "decision_reason" text;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "annual_rate_bps" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "emi_amount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "outstanding_principal" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "disbursed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "repayments" ADD CONSTRAINT "repayments_loan_id_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "repayments_loan_idx" ON "repayments" USING btree ("loan_id");--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_product_id_loan_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."loan_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_decision_by_users_id_fk" FOREIGN KEY ("decision_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "loans_borrower_idx" ON "loans" USING btree ("borrower_id");--> statement-breakpoint
CREATE INDEX "loans_status_idx" ON "loans" USING btree ("status");