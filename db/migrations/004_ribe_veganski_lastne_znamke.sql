-- Novi kategoriji in oznaka lastne blagovne znamke trgovca.
insert into categories (slug, name, sort) values
 ('ribe', 'Ribe in morski izdelki', 2),
 ('veganski', 'Veganski izdelki', 11)
on conflict (slug) do nothing;

update categories c set sort = v.sort from (values
 ('meso',1),('ribe',2),('mleko',3),('sadje-zelenjava',4),('pekovski',5),('osnovna',6),('pijace',7),
 ('zamrznjena',8),('kava-caj',9),('sladkarije',10),('veganski',11),('ostalo',12)) as v(slug, sort)
where c.slug = v.slug;

alter table offers add column if not exists private_label boolean not null default false;
alter table products add column if not exists private_label boolean not null default false;

-- Znane lastne blagovne znamke (izhodišče; dopolnjuje se v administraciji pod Viri, nastavitev private_labels).
-- Znamka z imenom trgovca (npr. Spar, Mercator, Tuš, Jager) se šteje za lastno znamko tudi brez seznama.
update retailers set settings = settings || jsonb_build_object('private_labels', v.labels::jsonb) from (values
 ('lidl', '["Pilos","Milbona","Solevita","Freeway","Crownfield","Bellarom","Fin Carré","Vemondo","Chef Select","Deluxe","Snack Day","Combino","Alesto","Dulano","Nixe","Favorina"]'),
 ('hofer', '["Milfina","Choceur","Moser Roth","Rio d''Oro","Natur aktiv","Zurück zum Ursprung","Almare"]'),
 ('spar', '["S-Budget","Spar Premium","Spar Natur pur","Spar Veggie","Spar Free From"]')
) as v(slug, labels)
where retailers.slug = v.slug and not (retailers.settings ? 'private_labels');

drop view if exists v_offers;
create view v_offers as
select o.*,
  r.slug as retailer_slug, r.name as retailer_name,
  c.slug as category_slug, c.name as category_name,
  f.source_url as flyer_url, f.title as flyer_title, f.status as flyer_status, p.page_no, p.image_path as page_image,
  pr.group_id, pr.ean, g.name as group_name
from offers o
join retailers r on r.id = o.retailer_id
join flyers f on f.id = o.flyer_id
join flyer_pages p on p.id = o.page_id
left join categories c on c.id = o.category_id
left join products pr on pr.id = o.product_id
left join product_groups g on g.id = pr.group_id;
