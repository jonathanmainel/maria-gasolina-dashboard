alter table public.dashboard_network_units
  drop constraint dashboard_network_units_client_id_normalized_unit_name_norm_key,
  drop constraint dashboard_network_units_original_lengths_check,
  drop constraint dashboard_network_units_normalized_values_check;
alter table public.dashboard_network_units add constraint dashboard_network_units_location_lengths_check check (
  char_length(unit_name)<=200 and char_length(neighborhood)<=200 and char_length(city)<=120
  and char_length(state)<=20 and char_length(postal_code)<=32
);
create table public.dashboard_network_unit_backups (
  id bigint generated always as identity primary key,
  client_id bigint not null references public.dashboard_clients(id),
  replaced_by_import_id bigint not null references public.dashboard_network_unit_imports(id),
  rows jsonb not null check (jsonb_typeof(rows) = 'array'),
  created_at timestamptz not null default now(),
  unique (replaced_by_import_id)
);
alter table public.dashboard_network_unit_backups enable row level security;
revoke all on public.dashboard_network_unit_backups from public, anon, authenticated;
grant select, insert on public.dashboard_network_unit_backups to service_role;
grant usage, select on sequence public.dashboard_network_unit_backups_id_seq to service_role;
do $$ begin
  if to_regprocedure('public.replace_dashboard_network_units(bigint,jsonb)') is not null then
    revoke execute on function public.replace_dashboard_network_units(bigint,jsonb) from public, anon, authenticated, service_role;
  end if;
end $$;

create function public.replace_dashboard_network_locations(p_import_id bigint, p_expected_import_id bigint, p_units jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_import public.dashboard_network_unit_imports%rowtype; v_current bigint; v_count integer;
begin
  select * into v_import from public.dashboard_network_unit_imports where id=p_import_id and status='processing' for update;
  if not found then raise exception 'IMPORT_NOT_PROCESSING'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('dashboard_network_units|'||v_import.client_id::text,0));
  if not exists (select 1 from public.dashboard_client_users m join public.dashboard_clients c on c.id=m.client_id
      where m.client_id=v_import.client_id and m.user_id=v_import.created_by and m.role in ('admin','editor') and c.active) then
    raise exception 'CLIENT_FORBIDDEN' using errcode='42501';
  end if;
  select id into v_current from public.dashboard_network_unit_imports where client_id=v_import.client_id and status='success' order by completed_at desc,id desc limit 1;
  if v_current is distinct from p_expected_import_id then raise exception 'STALE_PREVIEW'; end if;
  if jsonb_typeof(p_units) <> 'array' or jsonb_array_length(p_units) = 0 or jsonb_array_length(p_units) <> v_import.total_rows then
    raise exception 'IMPORT_ROW_COUNT_MISMATCH';
  end if;
  insert into public.dashboard_network_unit_backups(client_id,replaced_by_import_id,rows)
    select v_import.client_id,v_import.id,coalesce(jsonb_agg(to_jsonb(u) order by u.id),'[]'::jsonb)
    from public.dashboard_network_units u where u.client_id=v_import.client_id;
  delete from public.dashboard_network_units where client_id=v_import.client_id;
  insert into public.dashboard_network_units(client_id,import_id,source_row_number,unit_name,neighborhood,city,state,postal_code,
    normalized_unit_name,normalized_neighborhood,normalized_city,normalized_state,normalized_postal_code,
    municipality_ibge_code,municipality_name,latitude,longitude,geography_status)
  select v_import.client_id,v_import.id,r.source_row_number,r.unit_name,r.neighborhood,r.city,r.state,r.postal_code,
    r.normalized_unit_name,r.normalized_neighborhood,r.normalized_city,r.normalized_state,r.normalized_postal_code,
    r.municipality_ibge_code,r.municipality_name,r.latitude,r.longitude,r.geography_status
  from jsonb_populate_recordset(null::public.dashboard_network_units,p_units) r;
  get diagnostics v_count = row_count;
  if v_count <> v_import.total_rows then raise exception 'IMPORT_INSERT_COUNT_MISMATCH'; end if;
  update public.dashboard_network_unit_imports set status='success',completed_at=now(),error_code=null where id=v_import.id;
  return jsonb_build_object('import_id',v_import.id,'inserted_rows',v_count,'snapshot_replaced',true);
end $$;
revoke all on function public.replace_dashboard_network_locations(bigint,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.replace_dashboard_network_locations(bigint,bigint,jsonb) to service_role;
