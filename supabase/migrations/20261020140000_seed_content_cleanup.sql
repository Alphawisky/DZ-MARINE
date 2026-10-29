/*
  Data cleanup for the base directory seed.

  Two strings in the original seed contain stray CJK characters (likely an
  encoding/copy accident): "能力" in a document title and "副本" in a safety
  note. Correct them without touching the already-applied seed migration.
*/

UPDATE public.directory_entries
SET name = replace(name, '能力', 'capacité')
WHERE name LIKE '%能力%';

UPDATE public.directory_entries
SET content = replace(content, ',副本.', ', etc.')
WHERE content LIKE '%,副本.%';

UPDATE public.directory_entries
SET content = replace(content, '副本', 'etc.')
WHERE content LIKE '%副本%';

NOTIFY pgrst, 'reload schema';
