CREATE TABLE "playtime" (
	"owner" uuid NOT NULL,
	"day" integer NOT NULL,
	"missions" integer DEFAULT 0 NOT NULL,
	"headquarters" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "playtime_owner_day_pk" PRIMARY KEY("owner","day"),
	CONSTRAINT "playtime_nonnegative" CHECK ("playtime"."missions" >= 0 and "playtime"."headquarters" >= 0)
);
--> statement-breakpoint
ALTER TABLE "playtime" ADD CONSTRAINT "playtime_owner_players_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "playtime_day" ON "playtime" USING btree ("day");--> statement-breakpoint
-- Earlier missions only recorded combat time. Each run's last checkpoint holds its full combat time.
INSERT INTO "playtime" ("owner", "day", "missions")
SELECT "owner", floor(extract(epoch FROM "ended") / 86400)::integer, sum("seconds")::integer
FROM (
	SELECT "owner", max("created_at") AS "ended", max(("reward"->>'seconds')::integer) AS "seconds"
	FROM "checkpoints"
	GROUP BY "owner", "realm", "run_id"
) AS "finished"
WHERE "seconds" > 0
GROUP BY 1, 2;
