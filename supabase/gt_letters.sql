-- 每日感恩祝福卡：祝福交換（gt_ 開頭，只新增，不動其他資料）
create table if not exists gt_letters (
  id bigint generated always as identity primary key,
  vid text not null,                         -- 寫信的手機代號（隨機，不顯示）
  day date not null,                         -- 台灣日期
  body text not null check (char_length(body) between 1 and 100),
  hidden boolean not null default false,     -- 後台隱藏
  sent_count int not null default 0,         -- 被幾位朋友收到
  thanks int not null default 0,             -- 收到幾個謝謝
  created_at timestamptz not null default now(),
  unique (vid, day)                          -- 每人每天寄 1 封
);
create index if not exists gt_letters_pick_idx on gt_letters (hidden, created_at desc);

create table if not exists gt_receipts (
  id bigint generated always as identity primary key,
  vid text not null,                         -- 收信的手機代號
  day date not null,
  letter_id bigint references gt_letters(id) on delete set null,  -- 收到哪一封（底信時是空的）
  seed_idx int,                              -- 沒有真人信時，用系統準備的祝福
  thanked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (vid, day)                          -- 每人每天收 1 封
);
create index if not exists gt_receipts_vid_idx on gt_receipts (vid);

alter table gt_letters enable row level security;
alter table gt_receipts enable row level security;
revoke all on gt_letters, gt_receipts from anon, authenticated;
