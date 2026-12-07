BEGIN;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS audience text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'products_audience_allowed'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_audience_allowed
      CHECK (audience IS NULL OR audience IN ('women', 'men', 'unisex'));
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.customer_wishlists (
  customer_auth_id uuid NOT NULL REFERENCES public.customer_profiles(auth_id) ON DELETE CASCADE,
  product_id integer NOT NULL REFERENCES public.products(product_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_auth_id, product_id)
);

CREATE INDEX IF NOT EXISTS customer_wishlists_product_idx
  ON public.customer_wishlists (product_id, customer_auth_id);

ALTER TABLE public.customer_wishlists ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'customer_wishlists'
      AND policyname = 'customer_wishlists_read_own'
  ) THEN
    CREATE POLICY customer_wishlists_read_own
      ON public.customer_wishlists FOR SELECT TO authenticated
      USING (customer_auth_id = (SELECT auth.uid()));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'customer_wishlists'
      AND policyname = 'customer_wishlists_insert_own'
  ) THEN
    CREATE POLICY customer_wishlists_insert_own
      ON public.customer_wishlists FOR INSERT TO authenticated
      WITH CHECK (
        customer_auth_id = (SELECT auth.uid())
        AND EXISTS (
          SELECT 1
          FROM public.customer_profiles profile
          WHERE profile.auth_id = (SELECT auth.uid())
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'customer_wishlists'
      AND policyname = 'customer_wishlists_delete_own'
  ) THEN
    CREATE POLICY customer_wishlists_delete_own
      ON public.customer_wishlists FOR DELETE TO authenticated
      USING (customer_auth_id = (SELECT auth.uid()));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS sales_sale_date_id_idx
  ON public.sales (sale_date DESC, sale_id DESC);

COMMIT;
