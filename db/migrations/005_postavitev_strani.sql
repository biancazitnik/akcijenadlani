-- Besedilo strani s položaji (iz PDF ali OCR), iz katerega pravila preberejo ponudbe brez AI.
alter table flyer_pages add column if not exists layout jsonb;
alter table flyer_pages alter column image_path drop not null;
