create or replace function public.get_dashboard_network_units(
  p_client_slug text
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_client_id bigint;
  v_units jsonb;
  v_cities jsonb;
  v_summary jsonb;
begin
  select dc.id
  into v_client_id
  from public.dashboard_clients dc
  where dc.slug = p_client_slug
    and dc.active = true
    and (select private.is_dashboard_client_member(dc.id));

  if v_client_id is null then
    raise exception 'DASHBOARD_CLIENT_NOT_FOUND_OR_FORBIDDEN'
      using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', u.id,
        'source_row_number', u.source_row_number,
        'unit_name', u.unit_name,
        'neighborhood', u.neighborhood,
        'city', u.city,
        'state', u.state,
        'postal_code', u.postal_code,
        'normalized_city', u.normalized_city,
        'normalized_state', u.normalized_state,
        'municipality_ibge_code', u.municipality_ibge_code,
        'municipality_name', u.municipality_name,
        'latitude', u.latitude,
        'longitude', u.longitude,
        'geography_status', u.geography_status
      )
      order by u.normalized_state, u.normalized_city,
        u.normalized_unit_name, u.id
    ),
    '[]'::jsonb
  )
  into v_units
  from public.dashboard_network_units u
  where u.client_id = v_client_id;

  with city_rows as (
    select
      u.normalized_city,
      u.normalized_state,
      coalesce(
        max(u.municipality_name) filter (where u.geography_status = 'resolved'),
        min(u.city)
      ) as city,
      count(*)::integer as unit_count,
      bool_and(u.geography_status = 'resolved') as resolved,
      case
        when bool_and(u.geography_status = 'resolved') then max(u.municipality_ibge_code)
        else null
      end as municipality_ibge_code,
      case
        when bool_and(u.geography_status = 'resolved') then max(u.latitude)
        else null
      end as latitude,
      case
        when bool_and(u.geography_status = 'resolved') then max(u.longitude)
        else null
      end as longitude
    from public.dashboard_network_units u
    where u.client_id = v_client_id
    and u.geography_status = 'resolved'
    group by u.normalized_city, u.normalized_state
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'city', c.city,
        'state', c.normalized_state,
        'normalized_city', c.normalized_city,
        'unit_count', c.unit_count,
        'resolved', c.resolved,
        'municipality_ibge_code', c.municipality_ibge_code,
        'latitude', c.latitude,
        'longitude', c.longitude
      )
      order by c.normalized_state, c.normalized_city
    ),
    '[]'::jsonb
  )
  into v_cities
  from city_rows c;

  with latest_import as (
    select i.*
    from public.dashboard_network_unit_imports i
    where i.client_id = v_client_id
      and i.status = 'success'
    order by i.completed_at desc, i.id desc
    limit 1
  ),
  unit_totals as (
    select
      count(*)::integer as total_units,
      count(distinct u.municipality_ibge_code) filter (where u.geography_status = 'resolved')::integer as total_cities,
      count(*) filter (where u.geography_status = 'unresolved')::integer as unresolved_cities
    from public.dashboard_network_units u
    where u.client_id = v_client_id
  )
  select jsonb_build_object(
    'total_units', t.total_units,
    'total_cities', t.total_cities,
    'unresolved_cities', t.unresolved_cities,
    'last_import_at', i.completed_at,
    'last_import', case
      when i.id is null then null
      else jsonb_build_object(
        'id', i.id,
        'filename', i.filename,
        'status', i.status,
        'total_rows', i.total_rows,
        'valid_rows', i.valid_rows,
        'duplicate_rows', i.duplicate_rows,
        'invalid_rows', i.invalid_rows,
        'unresolved_cities', i.unresolved_cities,
        'created_at', i.created_at,
        'completed_at', i.completed_at
      )
    end
  )
  into v_summary
  from unit_totals t
  left join latest_import i on true;

  return jsonb_build_object(
    'units', v_units,
    'cities', v_cities,
    'summary', v_summary,
    'headquarters', jsonb_build_object(
      'city', 'Campinas',
      'state', 'SP'
    )
  );
end;
$$;
