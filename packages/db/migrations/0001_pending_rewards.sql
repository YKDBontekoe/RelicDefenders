CREATE TABLE IF NOT EXISTS "pending_rewards" (
	"sequence" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "pending_rewards_sequence_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"season" text NOT NULL,
	"run_id" uuid NOT NULL,
	"checkpoint" text NOT NULL,
	"reward" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pending_reward_realm" CHECK ("pending_rewards"."realm" in ('eternal', 'seasonal')),
	CONSTRAINT "pending_rewards_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "pending_reward_once" ON "pending_rewards" USING btree ("owner","realm","run_id","checkpoint");
