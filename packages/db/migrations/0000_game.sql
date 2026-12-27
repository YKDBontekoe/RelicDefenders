CREATE TABLE "balances" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"currency" text NOT NULL,
	"amount" bigint NOT NULL,
	CONSTRAINT "balances_owner_realm_currency_pk" PRIMARY KEY("owner","realm","currency"),
	CONSTRAINT "balance_positive" CHECK ("balances"."amount" between 0 and 9007199254740991)
);
--> statement-breakpoint
CREATE TABLE "checkpoints" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"run_id" uuid NOT NULL,
	"checkpoint" text NOT NULL,
	"reward" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checkpoints_owner_realm_run_id_checkpoint_pk" PRIMARY KEY("owner","realm","run_id","checkpoint")
);
--> statement-breakpoint
CREATE TABLE "drop_claims" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"run_id" uuid NOT NULL,
	"drop_id" text NOT NULL,
	"checkpoint" text NOT NULL,
	CONSTRAINT "drop_claims_owner_realm_run_id_drop_id_pk" PRIMARY KEY("owner","realm","run_id","drop_id")
);
--> statement-breakpoint
CREATE TABLE "companions" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"id" uuid PRIMARY KEY NOT NULL,
	"hero" uuid,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "heroes" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"id" uuid PRIMARY KEY NOT NULL,
	"deck_slot" integer,
	"data" jsonb NOT NULL,
	CONSTRAINT "deck_size" CHECK ("heroes"."deck_slot" between 0 and 3)
);
--> statement-breakpoint
CREATE TABLE "player_identities" (
	"auth_id" text PRIMARY KEY NOT NULL,
	"player_id" uuid NOT NULL,
	"converted_to" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "item_instances" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"location" text NOT NULL,
	"parent" uuid,
	"slot" integer,
	"data" jsonb NOT NULL,
	CONSTRAINT "item_kind" CHECK ("item_instances"."kind" in ('gear','rune')),
	CONSTRAINT "item_location" CHECK ("item_instances"."location" in ('equipped','bag','vault','overflow','season','escrow','socket')),
	CONSTRAINT "item_slot" CHECK (("item_instances"."location" in ('equipped','socket') and "item_instances"."parent" is not null and "item_instances"."slot" is not null and "item_instances"."slot" between 0 and 15) or ("item_instances"."location" not in ('equipped','socket') and "item_instances"."parent" is null and "item_instances"."slot" is null))
);
--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"operation" text NOT NULL,
	"currency" text NOT NULL,
	"change" bigint NOT NULL,
	"balance" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_entries_owner_realm_operation_currency_pk" PRIMARY KEY("owner","realm","operation","currency")
);
--> statement-breakpoint
CREATE TABLE "market_listings" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"id" uuid PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner" uuid NOT NULL,
	"target" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_outbox" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"operation" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"cosmetics" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "players_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "realm_memberships" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"revision" integer NOT NULL,
	"state" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "realm_memberships_owner_realm_pk" PRIMARY KEY("owner","realm"),
	CONSTRAINT "realm_name" CHECK ("realm_memberships"."realm" in ('eternal','seasonal'))
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"operation" text NOT NULL,
	"revision" integer NOT NULL,
	"kind" text NOT NULL,
	"details" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "receipts_owner_realm_operation_pk" PRIMARY KEY("owner","realm","operation")
);
--> statement-breakpoint
CREATE TABLE "friend_edges" (
	"owner" uuid NOT NULL,
	"target" uuid NOT NULL,
	"state" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "friend_edges_owner_target_pk" PRIMARY KEY("owner","target"),
	CONSTRAINT "friend_state" CHECK ("friend_edges"."state" in ('requested','accepted','blocked') and "friend_edges"."owner" <> "friend_edges"."target")
);
--> statement-breakpoint
CREATE TABLE "season_transfers" (
	"owner" uuid NOT NULL,
	"season" text NOT NULL,
	"details" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "season_transfers_owner_season_pk" PRIMARY KEY("owner","season")
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"realm" text NOT NULL,
	"season" text NOT NULL,
	"config" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seasons" (
	"name" text PRIMARY KEY NOT NULL,
	"active" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trade_sessions" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"id" uuid PRIMARY KEY NOT NULL,
	"target" uuid NOT NULL,
	"data" jsonb NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transfers" (
	"owner" uuid NOT NULL,
	"realm" text NOT NULL,
	"id" uuid PRIMARY KEY NOT NULL,
	"target" uuid NOT NULL,
	"season" text NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"price" integer NOT NULL,
	"fee" integer NOT NULL,
	"details" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "balances" ADD CONSTRAINT "balances_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balances" ADD CONSTRAINT "balances_owner_realm_realm_memberships_owner_realm_fk" FOREIGN KEY ("owner","realm") REFERENCES "public"."realm_memberships"("owner","realm") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkpoints" ADD CONSTRAINT "checkpoints_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkpoints" ADD CONSTRAINT "checkpoints_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drop_claims" ADD CONSTRAINT "drop_claims_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "drop_claims" ADD CONSTRAINT "drop_claims_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "companions" ADD CONSTRAINT "companions_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "companions" ADD CONSTRAINT "companions_owner_realm_realm_memberships_owner_realm_fk" FOREIGN KEY ("owner","realm") REFERENCES "public"."realm_memberships"("owner","realm") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "heroes" ADD CONSTRAINT "heroes_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "heroes" ADD CONSTRAINT "heroes_owner_realm_realm_memberships_owner_realm_fk" FOREIGN KEY ("owner","realm") REFERENCES "public"."realm_memberships"("owner","realm") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_identities" ADD CONSTRAINT "player_identities_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_instances" ADD CONSTRAINT "item_instances_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_instances" ADD CONSTRAINT "item_instances_owner_realm_realm_memberships_owner_realm_fk" FOREIGN KEY ("owner","realm") REFERENCES "public"."realm_memberships"("owner","realm") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_listings" ADD CONSTRAINT "market_listings_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_target_players_id_fk" FOREIGN KEY ("target") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_outbox" ADD CONSTRAINT "game_outbox_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "realm_memberships" ADD CONSTRAINT "realm_memberships_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_edges" ADD CONSTRAINT "friend_edges_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_edges" ADD CONSTRAINT "friend_edges_target_players_id_fk" FOREIGN KEY ("target") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "season_transfers" ADD CONSTRAINT "season_transfers_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trade_sessions" ADD CONSTRAINT "trade_sessions_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trade_sessions" ADD CONSTRAINT "trade_sessions_target_players_id_fk" FOREIGN KEY ("target") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_target_players_id_fk" FOREIGN KEY ("target") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "companion_owner" ON "companions" USING btree ("owner","realm");--> statement-breakpoint
CREATE UNIQUE INDEX "active_pet" ON "companions" USING btree ("hero");--> statement-breakpoint
CREATE UNIQUE INDEX "deck_order" ON "heroes" USING btree ("owner","realm","deck_slot");--> statement-breakpoint
CREATE UNIQUE INDEX "identity_active" ON "player_identities" USING btree ("player_id") WHERE "player_identities"."converted_to" is null;--> statement-breakpoint
CREATE INDEX "inventory_owner" ON "item_instances" USING btree ("owner","realm");--> statement-breakpoint
CREATE UNIQUE INDEX "slot_occupant" ON "item_instances" USING btree ("parent","slot");--> statement-breakpoint
CREATE INDEX "market_owner" ON "market_listings" USING btree ("owner","realm");--> statement-breakpoint
CREATE INDEX "market_expiry" ON "market_listings" USING btree ("expires");--> statement-breakpoint
CREATE INDEX "inbox" ON "messages" USING btree ("target","created_at");--> statement-breakpoint
CREATE INDEX "sent" ON "messages" USING btree ("owner","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "one_event" ON "game_outbox" USING btree ("owner","realm","operation");--> statement-breakpoint
CREATE INDEX "pending_events" ON "game_outbox" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "friends_target" ON "friend_edges" USING btree ("target");--> statement-breakpoint
CREATE UNIQUE INDEX "one_season" ON "seasons" USING btree ("active") WHERE "seasons"."active";--> statement-breakpoint
CREATE INDEX "active_trade" ON "trade_sessions" USING btree ("owner","target","realm");--> statement-breakpoint
CREATE INDEX "trade_expiry" ON "trade_sessions" USING btree ("expires");--> statement-breakpoint
CREATE INDEX "market_history" ON "transfers" USING btree ("realm","season","created_at");