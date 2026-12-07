BEGIN;

ALTER TABLE public.product_images
  ALTER COLUMN public_url DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS variant_id integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'product_images_variant_id_fkey'
      AND conrelid = 'public.product_images'::regclass
  ) THEN
    ALTER TABLE public.product_images
      ADD CONSTRAINT product_images_variant_id_fkey
      FOREIGN KEY (variant_id)
      REFERENCES public.product_variants(variant_id)
      ON DELETE CASCADE;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS product_images_variant_order_idx
  ON public.product_images (variant_id, sort_order, product_image_id)
  WHERE variant_id IS NOT NULL;

DO $$
BEGIN
  IF to_regclass('public.product_variant_images') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.product_variant_images legacy
      JOIN public.product_variants v ON v.variant_id = legacy.variant_id
      JOIN public.product_images existing ON existing.storage_path = legacy.storage_path
      WHERE existing.product_id <> v.product_id
        OR (
          existing.variant_id IS NOT NULL
          AND existing.variant_id <> legacy.variant_id
        )
    ) THEN
      RAISE EXCEPTION
        'Variant image paths conflict with existing product image records; resolve them before migration.';
    END IF;

    INSERT INTO public.product_images (
      product_id, variant_id, public_url, storage_path, alt_text, sort_order
    )
    SELECT
      v.product_id, legacy.variant_id, NULL, legacy.storage_path, legacy.alt_text, legacy.sort_order
    FROM public.product_variant_images legacy
    JOIN public.product_variants v ON v.variant_id = legacy.variant_id
    ON CONFLICT (storage_path) DO UPDATE
      SET variant_id = EXCLUDED.variant_id
      WHERE product_images.product_id = EXCLUDED.product_id
        AND (
          product_images.variant_id IS NULL
          OR product_images.variant_id = EXCLUDED.variant_id
        );

    DROP TABLE public.product_variant_images;
  END IF;
END
$$;

COMMIT;
