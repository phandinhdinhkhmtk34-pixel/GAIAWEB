-- 0014: each video sits in a fixed slot "chapter N, episode M" (Admin → 動画管理).
-- Safe to run more than once.

-- Episode number inside its chapter (1, 2, 3 …). Old test videos keep null = "not assigned".
alter table videos add column if not exists episode_no integer;
do $$ begin
  alter table videos add constraint videos_episode_no_range check (episode_no is null or episode_no between 1 and 999);
exception when duplicate_object then null; end $$;
create unique index if not exists videos_category_episode_uniq on videos (category_id, episode_no) where episode_no is not null;

-- How many episode slots each chapter shows (20 by default; Admin can add more).
alter table categories add column if not exists episode_count integer not null default 20;
do $$ begin
  alter table categories add constraint categories_episode_count_range check (episode_count between 1 and 200);
exception when duplicate_object then null; end $$;
