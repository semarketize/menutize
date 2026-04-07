
ALTER TABLE public.restaurants ADD COLUMN slug text UNIQUE;

UPDATE public.restaurants 
SET slug = LOWER(
  REGEXP_REPLACE(
    REGEXP_REPLACE(
      TRANSLATE(name, 'áàãâéèêíìóòõôúùüçÁÀÃÂÉÈÊÍÌÓÒÕÔÚÙÜÇ', 'aaaaeeeiiooooouuucAAAAEEEIIOOOOUUUC'),
      '[^a-zA-Z0-9\s-]', '', 'g'
    ),
    '\s+', '-', 'g'
  )
) || '-' || LEFT(id::text, 4);

ALTER TABLE public.restaurants ALTER COLUMN slug SET NOT NULL;
