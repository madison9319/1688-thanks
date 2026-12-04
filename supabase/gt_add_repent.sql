-- 2026-12-04 感恩牆加上「懺悔」：讓 gt_posts 可以存 repent 這一類
alter table gt_posts drop constraint if exists gt_posts_kind_check;
alter table gt_posts add constraint gt_posts_kind_check check (kind in ('thanks', 'bless', 'repent'));
