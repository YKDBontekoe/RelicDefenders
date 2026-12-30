CREATE TABLE "playtime" (
	"owner" uuid NOT NULL,
	"day" integer NOT NULL,
	"mode" integer NOT NULL,
	"map" integer NOT NULL,
	"hero" integer NOT NULL,
	"seconds" integer NOT NULL,
	CONSTRAINT "playtime_owner_day_mode_map_hero_pk" PRIMARY KEY("owner","day","mode","map","hero"),
	CONSTRAINT "playtime_seconds" CHECK ("playtime"."seconds" > 0)
);
--> statement-breakpoint
ALTER TABLE "playtime" ADD CONSTRAINT "playtime_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Earlier missions only recorded combat time. Each run's last checkpoint holds its full combat time.
-- The hero class was not recorded, so it stays -1.
INSERT INTO "playtime" ("owner", "day", "mode", "map", "hero", "seconds")
SELECT "owner", floor(extract(epoch FROM "ended") / 86400)::integer, "mode", "map", -1, sum("seconds")::integer
FROM (
	SELECT "owner", max("created_at") AS "ended",
		max(("reward"->'config'->>'mode')::integer) AS "mode",
		max(("reward"->'config'->>'map')::integer) AS "map",
		max(("reward"->>'seconds')::integer) AS "seconds"
	FROM "checkpoints"
	GROUP BY "owner", "realm", "run_id"
) AS "finished"
WHERE "seconds" > 0 AND "mode" IS NOT NULL AND "map" IS NOT NULL
GROUP BY 1, 2, 3, 4;
