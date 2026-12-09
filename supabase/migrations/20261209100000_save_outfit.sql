-- =====================================================================
-- save_outfit: create or update an outfit and replace its clothing items
-- in ONE transaction, so an outfit is never left half-saved.
--
-- security invoker: runs with the caller's rights, so every RLS policy on
-- outfits / outfit_items / clothing_items still applies.
-- p_items: [{"item_id": "<uuid>", "role": "top|bottom|footwear|outerwear|accessory|full_body|other"}, ...]
-- The colour palette is derived from the items' primary colours (in order).
-- =====================================================================
create or replace function public.save_outfit(
  p_outfit_id uuid,
  p_name text,
  p_items jsonb,
  p_description text default null,
  p_occasion text default null,
  p_style text default null,
  p_tags text[] default '{}',
  p_is_favourite boolean default false,
  p_rating smallint default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_count integer;
  v_visible integer;
  v_palette text[];
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Items must be a list' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_items);
  if v_count = 0 then
    raise exception 'Add at least one piece of clothing' using errcode = '22023';
  end if;
  if v_count > 20 then
    raise exception 'An outfit can have at most 20 pieces' using errcode = '22023';
  end if;

  -- Every item must be distinct and visible to the caller (i.e. their own).
  select count(distinct ci.id) into v_visible
  from jsonb_array_elements(p_items) e
  join public.clothing_items ci on ci.id = (e ->> 'item_id')::uuid;
  if v_visible <> v_count then
    raise exception 'Some clothing items were not found or are repeated' using errcode = 'P0002';
  end if;

  select coalesce(array_agg(colour order by first_pos), '{}') into v_palette
  from (
    select ci.primary_colour as colour, min(e.ord) as first_pos
    from jsonb_array_elements(p_items) with ordinality as e(value, ord)
    join public.clothing_items ci on ci.id = (e.value ->> 'item_id')::uuid
    where ci.primary_colour is not null
    group by ci.primary_colour
    order by min(e.ord)
    limit 8
  ) colours;

  if p_outfit_id is null then
    insert into public.outfits (name, description, occasion, style, tags, colour_palette, is_favourite, rating)
    values (btrim(p_name), p_description, p_occasion, p_style, coalesce(p_tags, '{}'), v_palette, coalesce(p_is_favourite, false), p_rating)
    returning id into v_id;
  else
    update public.outfits
    set name = btrim(p_name),
        description = p_description,
        occasion = p_occasion,
        style = p_style,
        tags = coalesce(p_tags, '{}'),
        colour_palette = v_palette,
        is_favourite = coalesce(p_is_favourite, false),
        rating = p_rating
    where id = p_outfit_id
    returning id into v_id;
    if v_id is null then
      raise exception 'Outfit not found' using errcode = 'P0002';
    end if;
    delete from public.outfit_items where outfit_id = v_id;
  end if;

  insert into public.outfit_items (outfit_id, clothing_item_id, item_role, position)
  select v_id, (e.value ->> 'item_id')::uuid, (e.value ->> 'role')::public.outfit_item_role, (e.ord - 1)::smallint
  from jsonb_array_elements(p_items) with ordinality as e(value, ord);

  return v_id;
end;
$$;

revoke all on function public.save_outfit(uuid, text, jsonb, text, text, text, text[], boolean, smallint) from public, anon;
grant execute on function public.save_outfit(uuid, text, jsonb, text, text, text, text[], boolean, smallint) to authenticated;
