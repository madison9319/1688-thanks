-- 2026-12-05 祝福交換改成「每天收到 3 封」：收信紀錄加上第幾封（slot 0、1、2）
alter table gt_receipts add column if not exists slot int not null default 0;
alter table gt_receipts drop constraint if exists gt_receipts_vid_day_key;
alter table gt_receipts add constraint gt_receipts_vid_day_slot_key unique (vid, day, slot);
