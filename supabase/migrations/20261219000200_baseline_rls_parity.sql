BEGIN;

ALTER TABLE public.sizes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'sizes'
      AND policyname = 'sizes_public_read'
  ) THEN
    CREATE POLICY sizes_public_read ON public.sizes
      FOR SELECT TO anon, authenticated USING (true);
  END IF;
END
$$;

COMMIT;
