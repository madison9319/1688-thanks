-- 每日感恩祝福卡：今天大家的感恩牆（gt_ 開頭，跟其他網站共用同一個 Supabase）
-- 只會新增 gt_ 開頭的兩張表，不會動到其他網站的資料。到 Supabase → SQL Editor 貼上執行一次即可。

create table if not exists gt_posts (
  id bigint generated always as identity primary key,
  vid text not null,                       -- 手機代號（隨機產生，不是個資，不會顯示）
  day date not null,                       -- 台灣日期
  kind text not null check (kind in ('thanks', 'bless', 'repent')),
  body text not null check (char_length(body) between 1 and 60),
  hidden boolean not null default false,   -- 後台隱藏
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vid, day, kind)                  -- 每人每天感恩、祝福各 1 則
);
create index if not exists gt_posts_day_idx on gt_posts (day, kind, created_at desc);

create table if not exists gt_banned (
  vid text primary key,                    -- 被封鎖的手機，之後不能再上牆
  created_at timestamptz not null default now()
);

-- 只有伺服器（service role）能讀寫，瀏覽器直接連資料庫一律擋掉
alter table gt_posts enable row level security;
alter table gt_banned enable row level security;
revoke all on gt_posts, gt_banned from anon, authenticated;
