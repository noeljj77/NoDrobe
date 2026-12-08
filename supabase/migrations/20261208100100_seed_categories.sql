-- =====================================================================
-- Built-in clothing categories (user_id IS NULL).
-- Reference data the app needs in every environment, so it lives in a
-- migration rather than seed.sql. Users can add their own categories later.
--
-- Note: Jackets and Coats live under Outerwear only (the brief listed them
-- under Tops too); one home per garment keeps filters unambiguous.
-- =====================================================================

with parents (slug, name, sort_order) as (
  values
    ('tops', 'Tops', 10),
    ('bottoms', 'Bottoms', 20),
    ('footwear', 'Footwear', 30),
    ('accessories', 'Accessories', 40),
    ('traditional', 'Traditional', 50),
    ('outerwear', 'Outerwear', 60)
)
insert into public.clothing_categories (user_id, parent_id, slug, name, sort_order)
select null, null, slug, name, sort_order from parents
on conflict do nothing;

with children (parent_slug, slug, name, sort_order) as (
  values
    ('tops', 't-shirts', 'T-shirts', 10),
    ('tops', 'oversized-t-shirts', 'Oversized T-shirts', 20),
    ('tops', 'shirts', 'Shirts', 30),
    ('tops', 'polo-shirts', 'Polo shirts', 40),
    ('tops', 'sweatshirts', 'Sweatshirts', 50),
    ('tops', 'hoodies', 'Hoodies', 60),
    ('tops', 'sweaters', 'Sweaters', 70),

    ('bottoms', 'jeans', 'Jeans', 10),
    ('bottoms', 'trousers', 'Trousers', 20),
    ('bottoms', 'chinos', 'Chinos', 30),
    ('bottoms', 'shorts', 'Shorts', 40),
    ('bottoms', 'joggers', 'Joggers', 50),
    ('bottoms', 'track-pants', 'Track pants', 60),
    ('bottoms', 'formal-trousers', 'Formal trousers', 70),

    ('footwear', 'sneakers', 'Sneakers', 10),
    ('footwear', 'running-shoes', 'Running shoes', 20),
    ('footwear', 'formal-shoes', 'Formal shoes', 30),
    ('footwear', 'boots', 'Boots', 40),
    ('footwear', 'sandals', 'Sandals', 50),
    ('footwear', 'slippers', 'Slippers', 60),

    ('accessories', 'watches', 'Watches', 10),
    ('accessories', 'belts', 'Belts', 20),
    ('accessories', 'sunglasses', 'Sunglasses', 30),
    ('accessories', 'caps', 'Caps', 40),
    ('accessories', 'hats', 'Hats', 50),
    ('accessories', 'bags', 'Bags', 60),
    ('accessories', 'jewellery', 'Jewellery', 70),
    ('accessories', 'other-accessories', 'Other accessories', 80),

    ('traditional', 'kurtas', 'Kurtas', 10),
    ('traditional', 'traditional-shirts', 'Traditional shirts', 20),
    ('traditional', 'dhoti-mundu', 'Dhoti / Mundu', 30),
    ('traditional', 'ethnic-trousers', 'Ethnic trousers', 40),
    ('traditional', 'traditional-footwear', 'Traditional footwear', 50),
    ('traditional', 'other-traditional', 'Other traditional wear', 60),

    ('outerwear', 'jackets', 'Jackets', 10),
    ('outerwear', 'blazers', 'Blazers', 20),
    ('outerwear', 'coats', 'Coats', 30),
    ('outerwear', 'rainwear', 'Rainwear', 40)
)
insert into public.clothing_categories (user_id, parent_id, slug, name, sort_order)
select null, p.id, c.slug, c.name, c.sort_order
from children c
join public.clothing_categories p
  on p.slug = c.parent_slug and p.parent_id is null and p.user_id is null
on conflict do nothing;
