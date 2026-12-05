-- 每日感恩祝福卡：後台「使用流量」（gt_ 開頭，只新增，不動其他資料）
create table if not exists gt_events (
  id bigint generated always as identity primary key,
  vid text not null,                                                   -- 手機代號（隨機，不是個資）
  day date not null default ((now() at time zone 'Asia/Taipei')::date), -- 台灣日期
  type text not null check (type in ('open', 'write', 'card', 'share', 'download', 'copy', 'linetext')),
  created_at timestamptz not null default now()
);
create index if not exists gt_events_day_idx on gt_events (day, type);

alter table gt_events enable row level security;
revoke all on gt_events from anon, authenticated;

-- 最近 N 天每天的統計
create or replace function gt_daily(p_days int default 30)
returns table (day date, visitors bigint, opens bigint, writers bigint, cards bigint, shares bigint, downloads bigint, copies bigint, linetexts bigint)
language sql stable as $$
  select e.day,
    count(distinct e.vid) filter (where e.type = 'open'),
    count(*) filter (where e.type = 'open'),
    count(distinct e.vid) filter (where e.type = 'write'),
    count(*) filter (where e.type = 'card'),
    count(*) filter (where e.type = 'share'),
    count(*) filter (where e.type = 'download'),
    count(*) filter (where e.type = 'copy'),
    count(*) filter (where e.type = 'linetext')
  from gt_events e
  where e.day > (now() at time zone 'Asia/Taipei')::date - p_days
  group by e.day
  order by e.day desc;
$$;
revoke execute on function gt_daily(int) from public, anon, authenticated;
grant execute on function gt_daily(int) to service_role;
