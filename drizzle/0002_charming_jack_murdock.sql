CREATE TABLE "ledger_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"seq" integer NOT NULL,
	"loan_id" uuid,
	"event_type" varchar(64) NOT NULL,
	"actor_id" uuid,
	"actor_role" varchar(24),
	"payload" jsonb NOT NULL,
	"payload_hash" varchar(64) NOT NULL,
	"prev_hash" varchar(64) NOT NULL,
	"hash" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_events_seq_unique" UNIQUE("seq"),
	CONSTRAINT "ledger_events_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
ALTER TABLE "ledger_events" ADD CONSTRAINT "ledger_events_loan_id_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_events" ADD CONSTRAINT "ledger_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ledger_events_loan_idx" ON "ledger_events" USING btree ("loan_id");--> statement-breakpoint
CREATE OR REPLACE FUNCTION prevent_ledger_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ledger_events is append-only: % is prohibited', TG_OP;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER ledger_events_no_update_delete
BEFORE UPDATE OR DELETE ON "ledger_events"
FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();