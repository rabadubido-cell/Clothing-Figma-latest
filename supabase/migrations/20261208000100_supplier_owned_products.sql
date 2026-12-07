BEGIN;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS supplier_id integer
  REFERENCES public.suppliers(supplier_id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS products_supplier_id_idx
  ON public.products (supplier_id);

COMMIT;
