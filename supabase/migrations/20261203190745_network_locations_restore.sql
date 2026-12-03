-- Service-only recovery. Authorization and expected snapshot are checked again under the import lock.
create function public.restore_dashboard_network_locations(p_backup_id bigint, p_expected_import_id bigint, p_actor uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare b public.dashboard_network_unit_backups%rowtype; prior public.dashboard_network_unit_imports%rowtype; current_id bigint; restore_id bigint; n integer; unresolved integer;
begin
  select * into b from public.dashboard_network_unit_backups where id=p_backup_id;
  if not found then raise exception 'BACKUP_NOT_FOUND'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('dashboard_network_units|'||b.client_id::text,0));
  if not exists (select 1 from public.dashboard_client_users m join public.dashboard_clients c on c.id=m.client_id where m.client_id=b.client_id and m.user_id=p_actor and m.role='admin' and c.active) then
    raise exception 'CLIENT_FORBIDDEN' using errcode='42501';
  end if;
  select * into prior from public.dashboard_network_unit_imports where client_id=b.client_id and status='success' order by completed_at desc,id desc limit 1;
  current_id:=prior.id;
  if current_id is distinct from p_expected_import_id then raise exception 'STALE_PREVIEW'; end if;
  n:=jsonb_array_length(b.rows);
  select count(*) into unresolved from jsonb_to_recordset(b.rows) as r(geography_status text) where r.geography_status='unresolved';
  insert into public.dashboard_network_unit_imports(client_id,filename,status,total_rows,valid_rows,duplicate_rows,invalid_rows,unresolved_cities,created_by,geography_source,geography_source_commit,geography_source_checksum)
  values(b.client_id,'Restauração de backup '||p_backup_id,'processing',n,n,0,0,unresolved,p_actor,prior.geography_source,prior.geography_source_commit,prior.geography_source_checksum) returning id into restore_id;
  insert into public.dashboard_network_unit_backups(client_id,replaced_by_import_id,rows)
    select b.client_id,restore_id,coalesce(jsonb_agg(to_jsonb(u) order by u.id),'[]'::jsonb) from public.dashboard_network_units u where u.client_id=b.client_id;
  delete from public.dashboard_network_units where client_id=b.client_id;
  insert into public.dashboard_network_units(client_id,import_id,source_row_number,unit_name,neighborhood,city,state,postal_code,normalized_unit_name,normalized_neighborhood,normalized_city,normalized_state,normalized_postal_code,municipality_ibge_code,municipality_name,latitude,longitude,geography_status)
  select b.client_id,restore_id,r.source_row_number,r.unit_name,r.neighborhood,r.city,r.state,r.postal_code,r.normalized_unit_name,r.normalized_neighborhood,r.normalized_city,r.normalized_state,r.normalized_postal_code,r.municipality_ibge_code,r.municipality_name,r.latitude,r.longitude,r.geography_status
  from jsonb_populate_recordset(null::public.dashboard_network_units,b.rows) r;
  update public.dashboard_network_unit_imports set status='success',completed_at=now() where id=restore_id;
  return jsonb_build_object('import_id',restore_id,'restored_rows',n);
end $$;
revoke all on function public.restore_dashboard_network_locations(bigint,bigint,uuid) from public,anon,authenticated;
grant execute on function public.restore_dashboard_network_locations(bigint,bigint,uuid) to service_role;
