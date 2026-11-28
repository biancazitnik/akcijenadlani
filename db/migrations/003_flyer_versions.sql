-- Zaznavanje spremembe kataloga brez ponovnega prenosa ter skrivanje ponudb iz zamenjanih letakov.
alter table flyers add column if not exists etag text;
alter table flyers add column if not exists content_length bigint;
create index if not exists flyers_external on flyers (retailer_id, external_id);

drop view if exists v_offers;
create view v_offers as
select o.*,
  r.slug as retailer_slug, r.name as retailer_name,
  c.slug as category_slug, c.name as category_name,
  f.source_url as flyer_url, f.title as flyer_title, f.status as flyer_status, p.page_no, p.image_path as page_image,
  pr.group_id, pr.ean
from offers o
join retailers r on r.id = o.retailer_id
join flyers f on f.id = o.flyer_id
join flyer_pages p on p.id = o.page_id
left join categories c on c.id = o.category_id
left join products pr on pr.id = o.product_id;
