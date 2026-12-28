CREATE TABLE "watchlist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"media_type" "media_type" NOT NULL,
	"tmdb_id" integer NOT NULL,
	"title" text NOT NULL,
	"release_date" date,
	"poster_path" text,
	"tmdb_vote_average" real,
	"tmdb_vote_count" integer,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "watchlist_type_tmdb_uidx" ON "watchlist" USING btree ("media_type","tmdb_id");