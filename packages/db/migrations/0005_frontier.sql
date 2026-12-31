-- Earlier development worlds already have these tables and their owner constraints.
-- Declare the keys inline so replay never adds a second key or replaces saved estates.
CREATE TABLE IF NOT EXISTS "frontier_estates" (
	"owner" uuid PRIMARY KEY NOT NULL,
	"revision" integer NOT NULL,
	"state" jsonb NOT NULL,
	"x" integer,
	"z" integer,
	"ruins_until" bigint,
	"siege" uuid,
	"battle" jsonb,
	CONSTRAINT "frontier_location" CHECK (("frontier_estates"."x" is null)=("frontier_estates"."z" is null)),
	CONSTRAINT "frontier_battle" CHECK (("frontier_estates"."siege" is null)=("frontier_estates"."battle" is null)),
	CONSTRAINT "frontier_estates_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "frontier_unlocks" (
	"owner" uuid NOT NULL,
	"plan" text NOT NULL,
	CONSTRAINT "frontier_unlocks_owner_plan_pk" PRIMARY KEY("owner","plan"),
	CONSTRAINT "frontier_unlocks_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "frontier_world" (
	"id" integer PRIMARY KEY NOT NULL,
	"seed" bigint NOT NULL,
	"version" integer NOT NULL,
	CONSTRAINT "one_frontier" CHECK ("frontier_world"."id"=1)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "frontier_area" ON "frontier_estates" USING btree ("x","z") WHERE "frontier_estates"."x" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "frontier_active" ON "frontier_estates" USING btree ("siege") WHERE "frontier_estates"."siege" is not null;