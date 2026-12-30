CREATE TABLE "daily_scores" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"season" text NOT NULL,
	"day" integer NOT NULL,
	"difficulty" integer NOT NULL,
	"party" integer NOT NULL,
	"seconds" integer NOT NULL,
	"run_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "daily_scores_owner_realm_season_day_difficulty_party_pk" PRIMARY KEY("owner","realm","season","day","difficulty","party"),
	CONSTRAINT "daily_realm" CHECK ("daily_scores"."realm" in ('eternal','seasonal')),
	CONSTRAINT "daily_party" CHECK ("daily_scores"."party" between 1 and 4),
	CONSTRAINT "daily_seconds" CHECK ("daily_scores"."seconds" > 0)
);
--> statement-breakpoint
ALTER TABLE "player_identities" ADD COLUMN "linked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "daily_scores" ADD CONSTRAINT "daily_scores_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_scores" ADD CONSTRAINT "daily_scores_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "daily_board" ON "daily_scores" USING btree ("realm","season","day","difficulty","party","seconds");--> statement-breakpoint
CREATE INDEX "daily_expiry" ON "daily_scores" USING btree ("day");