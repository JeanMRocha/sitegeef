begin;

drop policy if exists biblioteca_digital_storage_staff_insert on storage.objects;
create policy biblioteca_digital_storage_staff_insert
  on storage.objects for insert to authenticated
  with check (bucket_id = 'biblioteca-digital' and public.has_system_permission('pode_biblioteca_operar'));

drop policy if exists biblioteca_digital_storage_staff_select on storage.objects;
create policy biblioteca_digital_storage_staff_select
  on storage.objects for select to authenticated
  using (bucket_id = 'biblioteca-digital' and public.has_system_permission('pode_biblioteca_operar'));

drop policy if exists biblioteca_digital_storage_staff_update on storage.objects;
create policy biblioteca_digital_storage_staff_update
  on storage.objects for update to authenticated
  using (bucket_id = 'biblioteca-digital' and public.has_system_permission('pode_biblioteca_operar'))
  with check (bucket_id = 'biblioteca-digital' and public.has_system_permission('pode_biblioteca_operar'));

drop policy if exists biblioteca_digital_storage_staff_delete on storage.objects;
create policy biblioteca_digital_storage_staff_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'biblioteca-digital' and public.has_system_permission('pode_biblioteca_operar'));

commit;
