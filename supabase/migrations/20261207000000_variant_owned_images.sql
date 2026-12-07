BEGIN;

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;

UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/avif', 'image/png']
WHERE id = 'product-images';

COMMIT;
