begin;

update storage.buckets
set allowed_mime_types = array[
  'application/pdf', 'application/rtf', 'text/rtf', 'text/plain',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.presentation',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/msword', 'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint', 'video/x-msvideo', 'video/mpeg',
  'video/mp4', 'video/x-matroska', 'video/x-ms-wmv', 'image/jpeg',
  'image/png', 'image/gif', 'audio/ogg', 'video/ogg', 'audio/mpeg',
  'audio/x-ms-wma', 'text/csv'
]::text[]
where id = 'biblioteca-digital';

alter table public.biblioteca_acervo_digital
  drop constraint biblioteca_acervo_digital_content_type_check;
alter table public.biblioteca_acervo_digital
  add constraint biblioteca_acervo_digital_content_type_check check (content_type in (
    'application/pdf', 'application/rtf', 'text/rtf', 'text/plain',
    'application/vnd.oasis.opendocument.text',
    'application/vnd.oasis.opendocument.presentation',
    'application/vnd.oasis.opendocument.spreadsheet',
    'application/msword', 'application/vnd.ms-excel',
    'application/vnd.ms-powerpoint', 'video/x-msvideo', 'video/mpeg',
    'video/mp4', 'video/x-matroska', 'video/x-ms-wmv', 'image/jpeg',
    'image/png', 'image/gif', 'audio/ogg', 'video/ogg', 'audio/mpeg',
    'audio/x-ms-wma', 'text/csv'
  ));

commit;
