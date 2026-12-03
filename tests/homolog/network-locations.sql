begin;
do $$
declare c bigint := -987654321; uid uuid; i1 bigint; i2 bigint; i3 bigint; snapshot jsonb;
  data jsonb := '[{"source_row_number":2,"unit_name":"","neighborhood":"","city":"Campinas","state":"SP","postal_code":"","normalized_unit_name":"","normalized_neighborhood":"","normalized_city":"campinas","normalized_state":"SP","normalized_postal_code":"","municipality_ibge_code":3509502,"municipality_name":"Campinas","latitude":-22.9,"longitude":-47.0,"geography_status":"resolved"},{"source_row_number":3,"unit_name":"","neighborhood":"","city":"Campinas","state":"SP","postal_code":"","normalized_unit_name":"","normalized_neighborhood":"","normalized_city":"campinas","normalized_state":"SP","normalized_postal_code":"","municipality_ibge_code":3509502,"municipality_name":"Campinas","latitude":-22.9,"longitude":-47.0,"geography_status":"resolved"}]'::jsonb;
begin
  select id into uid from auth.users limit 1;
  insert into public.dashboard_clients(id,slug,name) overriding system value values(c,'codex-network-test','Teste isolado');
  insert into public.dashboard_client_users(client_id,user_id,role) values(c,uid,'editor');
  insert into public.dashboard_network_unit_imports(client_id,filename,status,total_rows,valid_rows,duplicate_rows,invalid_rows,unresolved_cities,created_by,geography_source,geography_source_commit,geography_source_checksum)
    values(c,'test.csv','processing',2,2,0,0,0,uid,'test',repeat('a',40),repeat('A',64)) returning id into i1;
  perform public.replace_dashboard_network_locations(i1,null,data);
  if (select count(*) from public.dashboard_network_units where client_id=c)<>2 then raise exception 'duplicate rows lost'; end if;
  insert into public.dashboard_network_unit_imports(client_id,filename,status,total_rows,valid_rows,duplicate_rows,invalid_rows,unresolved_cities,created_by,geography_source,geography_source_commit,geography_source_checksum)
    values(c,'test2.csv','processing',2,2,0,0,0,uid,'test',repeat('a',40),repeat('A',64)) returning id into i2;
  begin perform public.replace_dashboard_network_locations(i2,null,data); raise exception 'stale preview accepted';
    exception when raise_exception then if sqlerrm <> 'STALE_PREVIEW' then raise; end if; end;
  if (select count(*) from public.dashboard_network_units where client_id=c)<>2 then raise exception 'stale damaged snapshot'; end if;
  perform public.replace_dashboard_network_locations(i2,i1,jsonb_set(data,'{0,postal_code}','"99999-999"'::jsonb));
  if (select jsonb_array_length(rows) from public.dashboard_network_unit_backups where replaced_by_import_id=i2)<>2 then raise exception 'backup missing'; end if;
  insert into public.dashboard_network_unit_imports(client_id,filename,status,total_rows,valid_rows,duplicate_rows,invalid_rows,unresolved_cities,created_by,geography_source,geography_source_commit,geography_source_checksum)
    values(c,'failure.csv','processing',2,2,0,0,0,uid,'test',repeat('a',40),repeat('A',64)) returning id into i3;
  begin
    perform public.replace_dashboard_network_locations(i3,i2,jsonb_set(data,'{0,geography_status}','"bad"'::jsonb));
    raise exception 'invalid write accepted';
  exception when check_violation then null; end;
  if (select count(*) from public.dashboard_network_units where client_id=c)<>2
     or not exists(select 1 from public.dashboard_network_units where client_id=c and postal_code='99999-999')
     or exists(select 1 from public.dashboard_network_unit_backups where replaced_by_import_id=i3) then
    raise exception 'failed write did not roll back';
  end if;
  update public.dashboard_client_users set role='admin' where client_id=c and user_id=uid;
  perform public.restore_dashboard_network_locations((select id from public.dashboard_network_unit_backups where replaced_by_import_id=i2),i2,uid);
  if (select count(*) from public.dashboard_network_units where client_id=c)<>2 or exists(select 1 from public.dashboard_network_units where client_id=c and postal_code<>'' ) then raise exception 'restore failed'; end if;
  select id into i2 from public.dashboard_network_unit_imports where client_id=c and status='success' order by completed_at desc,id desc limit 1;
  update public.dashboard_network_units set geography_status='unresolved', municipality_ibge_code=null, municipality_name=null, latitude=null, longitude=null where client_id=c and source_row_number=3;
  perform set_config('request.jwt.claim.sub',uid::text,true);
  snapshot:=public.get_dashboard_network_units('codex-network-test');
  if (snapshot->'summary'->>'total_units')::integer<>2 or (snapshot->'summary'->>'unresolved_cities')::integer<>1
    or jsonb_array_length(snapshot->'cities')<>1 or (snapshot->'cities'->0->>'unit_count')::integer<>1 then
    raise exception 'pending row hid or inflated resolved municipality';
  end if;
  update public.dashboard_client_users set role='viewer' where client_id=c and user_id=uid;
  insert into public.dashboard_network_unit_imports(client_id,filename,status,total_rows,valid_rows,duplicate_rows,invalid_rows,unresolved_cities,created_by,geography_source,geography_source_commit,geography_source_checksum)
    values(c,'viewer.csv','processing',2,2,0,0,0,uid,'test',repeat('a',40),repeat('A',64)) returning id into i3;
  begin perform public.replace_dashboard_network_locations(i3,i2,data); raise exception 'viewer accepted'; exception when insufficient_privilege then null; end;
  if (select count(*) from public.dashboard_network_units where client_id=c)<>2 then raise exception 'viewer damaged snapshot'; end if;
end $$;
rollback;
select 'ok' as result;
