-- Rebuild low-stock alerts with the same velocity-driven ROP and warehouse-aware
-- stock/commitments used by the operations UI and planning rules.
drop view if exists public.low_stock_alerts;

create view public.low_stock_alerts
with (security_invoker = true)
as
with sales_30 as (
  select
    si.variant_id,
    s.warehouse_id,
    sum(si.quantity)::numeric as units_sold
  from public.sale_items si
  join public.sales s on s.sale_id = si.sale_id
  where s.status = 'Completed'
    and s.sale_date >= now() - interval '30 days'
  group by si.variant_id, s.warehouse_id
),
inbound as (
  select
    poi.variant_id,
    po.warehouse_id,
    sum(greatest(poi.quantity_ordered - coalesce((
      select sum(r.quantity_received)
      from public.po_receipts r
      where r.po_item_id = poi.po_item_id and r.status = 'Accepted'
    ), 0), 0))::numeric as outstanding
  from public.purchase_order_items poi
  join public.purchase_orders po on po.purchase_order_id = poi.purchase_order_id
  where po.status in ('Ordered', 'Partially Received')
  group by poi.variant_id, po.warehouse_id
),
base as (
  select
    i.warehouse_id,
    pv.variant_id,
    pv.sku,
    p.product_name,
    c.category_name,
    pv.size,
    pv.color,
    i.quantity_on_hand,
    i.safety_stock,
    coalesce(s30.units_sold, 0) as units_sold_30_days,
    coalesce(inb.outstanding, 0) as inbound_quantity,
    coalesce(rec.lead_time_days, 7) as lead_time_days,
    greatest(0, ceil(
      (coalesce(s30.units_sold, 0) / 30) * coalesce(rec.lead_time_days, 7)
      + i.safety_stock
    ))::integer as reorder_point,
    rec.supplier_id,
    rec.supplier_name,
    rec.unit_cost
  from public.inventory i
  join public.product_variants pv on pv.variant_id = i.variant_id
  join public.products p on p.product_id = pv.product_id
  join public.categories c on c.category_id = p.category_id
  left join sales_30 s30
    on s30.variant_id = i.variant_id and s30.warehouse_id = i.warehouse_id
  left join inbound inb
    on inb.variant_id = i.variant_id and inb.warehouse_id = i.warehouse_id
  left join lateral (
    select s.supplier_id, s.supplier_name, sp.unit_cost, s.lead_time_days
    from public.supplier_products sp
    join public.suppliers s on s.supplier_id = sp.supplier_id
    where sp.variant_id = pv.variant_id and s.status = 'Active'
    order by sp.unit_cost, s.lead_time_days, s.supplier_id
    limit 1
  ) rec on true
)
select
  warehouse_id,
  variant_id,
  sku,
  product_name,
  category_name,
  size,
  color,
  quantity_on_hand,
  reorder_point,
  safety_stock,
  greatest(
    reorder_point - quantity_on_hand - inbound_quantity,
    case when reorder_point + safety_stock - quantity_on_hand > 0 then 1 else 0 end
  )::integer as suggested_order_qty,
  supplier_id,
  supplier_name,
  unit_cost as suggested_supplier_unit_cost,
  lead_time_days as suggested_supplier_lead_time_days
from base
where quantity_on_hand <= reorder_point
   or quantity_on_hand + inbound_quantity <= reorder_point;

grant select on public.low_stock_alerts to authenticated, service_role;
