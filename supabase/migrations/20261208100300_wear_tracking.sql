-- =====================================================================
-- NoDrobe — wear tracking.
-- wear_count and last_worn_on on clothing_items are derived from
-- wear_history by trigger, so they can never drift from the history,
-- whatever client (or import) writes the history.
-- =====================================================================

-- Recompute stats for one item. SECURITY DEFINER because clients have no
-- UPDATE privilege on the derived columns; it only ever touches the item
-- whose history row changed, and that change already passed RLS.
create or replace function private.refresh_item_wear_stats(target_item_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.clothing_items ci
  set wear_count = s.cnt,
      last_worn_on = s.last_on
  from (
    select count(*)::integer as cnt, max(wh.worn_on) as last_on
    from public.wear_history wh
    where wh.clothing_item_id = target_item_id
  ) s
  where ci.id = target_item_id
    and (ci.wear_count is distinct from s.cnt or ci.last_worn_on is distinct from s.last_on);
$$;

create or replace function private.on_wear_history_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform private.refresh_item_wear_stats(new.clothing_item_id);
  end if;
  if tg_op in ('DELETE', 'UPDATE') then
    perform private.refresh_item_wear_stats(old.clothing_item_id);
  end if;
  return null;
end;
$$;

create trigger wear_history_sync_item_stats
  after insert or update or delete on public.wear_history
  for each row execute function private.on_wear_history_change();

revoke all on function private.refresh_item_wear_stats(uuid) from public;
revoke all on function private.on_wear_history_change() from public;

-- ---------------------------------------------------------------------
-- mark_items_worn — record that a set of items was worn on a date, in one
-- transaction. Duplicate (item, day) records are skipped, not errors.
-- Optionally sets their laundry status (pass NULL to leave it unchanged);
-- NoDrobe never assumes worn clothes go straight to the laundry.
-- Returns the number of new history rows.
-- ---------------------------------------------------------------------
create or replace function public.mark_items_worn(
  p_item_ids uuid[],
  p_worn_on date,
  p_outfit_id uuid default null,
  p_set_status public.laundry_status default null
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ids uuid[];
  v_owned integer;
  v_inserted integer;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct x), '{}') into v_ids from unnest(p_item_ids) as x where x is not null;
  if cardinality(v_ids) = 0 then
    raise exception 'No clothing items given' using errcode = '22023';
  end if;

  if p_worn_on is null or p_worn_on > current_date + 1 then
    raise exception 'Worn date cannot be in the future' using errcode = '22023';
  end if;

  select count(*) into v_owned from public.clothing_items ci where ci.id = any (v_ids);
  if v_owned <> cardinality(v_ids) then
    raise exception 'One or more clothing items were not found' using errcode = 'P0002';
  end if;

  if p_outfit_id is not null and not private.owns_outfit(p_outfit_id) then
    raise exception 'Outfit not found' using errcode = 'P0002';
  end if;

  insert into public.wear_history (user_id, clothing_item_id, outfit_id, worn_on)
  select v_uid, id, p_outfit_id, p_worn_on from unnest(v_ids) as id
  on conflict (clothing_item_id, worn_on) do nothing;
  get diagnostics v_inserted = row_count;

  if p_set_status is not null then
    update public.clothing_items set laundry_status = p_set_status where id = any (v_ids);
  end if;

  return v_inserted;
end;
$$;

-- mark_outfit_worn — convenience wrapper for a saved outfit.
create or replace function public.mark_outfit_worn(
  p_outfit_id uuid,
  p_worn_on date,
  p_set_status public.laundry_status default null
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if not private.owns_outfit(p_outfit_id) then
    raise exception 'Outfit not found' using errcode = 'P0002';
  end if;

  select array_agg(oi.clothing_item_id) into v_ids
  from public.outfit_items oi where oi.outfit_id = p_outfit_id;

  if v_ids is null then
    raise exception 'This outfit has no clothing items' using errcode = '22023';
  end if;

  return public.mark_items_worn(v_ids, p_worn_on, p_outfit_id, p_set_status);
end;
$$;

revoke all on function public.mark_items_worn(uuid[], date, uuid, public.laundry_status) from public, anon;
revoke all on function public.mark_outfit_worn(uuid, date, public.laundry_status) from public, anon;
grant execute on function public.mark_items_worn(uuid[], date, uuid, public.laundry_status) to authenticated;
grant execute on function public.mark_outfit_worn(uuid, date, public.laundry_status) to authenticated;
