--
-- PostgreSQL database dump
--

\restrict Th94ahUcUcDus5BY5Lhtj32uNJm0VhjHNpJf6eulJecZLHEyLlveuc1yfQjAU34

-- Dumped from database version 17.11
-- Dumped by pg_dump version 17.12

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--



--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--



--
-- Name: apply_inventory_transaction(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.apply_inventory_transaction() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
UPDATE inventory
SET quantity_on_hand = quantity_on_hand + NEW.quantity,
updated_at = NOW()
WHERE variant_id = NEW.variant_id
AND quantity_on_hand + NEW.quantity >= 0;

IF NOT FOUND THEN
RAISE EXCEPTION
'Inventory row missing or insufficient stock for variant %', NEW.variant_id;
END IF;
RETURN NEW;
END;
$$;


--
-- Name: apply_po_receipt(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.apply_po_receipt() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
v_variant_id INT;
v_purchase_order_id INT;
v_total_ordered BIGINT;
v_total_received BIGINT;
BEGIN
IF NEW.status = 'Accepted' THEN
SELECT variant_id, purchase_order_id
INTO v_variant_id, v_purchase_order_id
FROM purchase_order_items
WHERE po_item_id = NEW.po_item_id;

INSERT INTO inventory_transactions
  (variant_id, user_id, transaction_type, quantity, remarks)
VALUES
  (v_variant_id, NEW.received_by, 'RECEIPT', NEW.quantity_received,
   'Receipt ' || NEW.receipt_id || ', PO item ' || NEW.po_item_id);

SELECT COALESCE(SUM(quantity_ordered), 0)
  INTO v_total_ordered
  FROM purchase_order_items
 WHERE purchase_order_id = v_purchase_order_id;
SELECT COALESCE(SUM(r.quantity_received), 0)
  INTO v_total_received
  FROM po_receipts r
  JOIN purchase_order_items i ON i.po_item_id = r.po_item_id
 WHERE i.purchase_order_id = v_purchase_order_id
   AND r.status = 'Accepted';

UPDATE purchase_orders
   SET status = CASE
     WHEN v_total_received >= v_total_ordered THEN 'Received'
     ELSE 'Partially Received'
   END
 WHERE purchase_order_id = v_purchase_order_id;
END IF;
RETURN NEW;
END;
$$;


--
-- Name: create_inventory_for_variant(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.create_inventory_for_variant() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
INSERT INTO inventory (variant_id, quantity_on_hand, reorder_point, safety_stock)
VALUES (NEW.variant_id, 0, 10, 5);
RETURN NEW;
END;
$$;


--
-- Name: prevent_direct_stock_update(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prevent_direct_stock_update() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
IF NEW.quantity_on_hand <> OLD.quantity_on_hand AND pg_trigger_depth() = 1 THEN
RAISE EXCEPTION 'Change stock by inserting an inventory transaction';
END IF;
RETURN NEW;
END;
$$;


--
-- Name: prevent_ledger_edit(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prevent_ledger_edit() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
RAISE EXCEPTION '% rows are immutable; record a correction instead', TG_TABLE_NAME;
END;
$$;


--
-- Name: prevent_received_po_item_edit(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.prevent_received_po_item_edit() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
IF EXISTS (
SELECT 1 FROM po_receipts WHERE po_item_id = OLD.po_item_id
) THEN
RAISE EXCEPTION 'PO item % cannot be changed after a receipt is recorded',
OLD.po_item_id;
END IF;
IF TG_OP = 'DELETE' THEN
RETURN OLD;
END IF;
RETURN NEW;
END;
$$;


--
-- Name: record_sale_item_transaction(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.record_sale_item_transaction() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
v_user_id UUID;
v_status VARCHAR(20);
BEGIN
SELECT user_id, status INTO v_user_id, v_status
FROM sales WHERE sale_id = NEW.sale_id;

IF v_status <> 'Completed' THEN
RAISE EXCEPTION 'Sale items can only be added to a Completed sale';
END IF;

INSERT INTO inventory_transactions
(variant_id, user_id, transaction_type, quantity, remarks)
VALUES
(NEW.variant_id, v_user_id, 'SALE', -NEW.quantity,
'Sale item ' || NEW.sale_item_id || ', sale ' || NEW.sale_id);
RETURN NEW;
END;
$$;


--
-- Name: restore_stock_for_cancelled_or_returned_sale(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.restore_stock_for_cancelled_or_returned_sale() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
IF OLD.status = 'Completed' AND NEW.status IN ('Cancelled', 'Returned') THEN
INSERT INTO inventory_transactions
(variant_id, user_id, transaction_type, quantity, remarks)
SELECT si.variant_id, NEW.user_id,
CASE WHEN NEW.status = 'Cancelled' THEN 'CANCELLATION' ELSE 'RETURN' END,
si.quantity,
'Sale ' || NEW.sale_id || ' marked ' || NEW.status
FROM sale_items si
WHERE si.sale_id = NEW.sale_id;
ELSIF OLD.status <> NEW.status THEN
RAISE EXCEPTION 'A Cancelled or Returned sale cannot be reopened or reclassified';
END IF;
RETURN NEW;
END;
$$;


--
-- Name: validate_po_receipt(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_po_receipt() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
v_ordered INT;
v_received INT;
v_po_status VARCHAR(30);
BEGIN
SELECT poi.quantity_ordered, po.status
INTO v_ordered, v_po_status
FROM purchase_order_items poi
JOIN purchase_orders po ON po.purchase_order_id = poi.purchase_order_id
WHERE poi.po_item_id = NEW.po_item_id
FOR UPDATE OF poi, po;

IF NOT FOUND THEN
RAISE EXCEPTION 'Purchase order item % does not exist', NEW.po_item_id;
END IF;
IF v_po_status NOT IN ('Ordered', 'Partially Received') THEN
RAISE EXCEPTION 'Only Ordered or Partially Received POs can receive deliveries';
END IF;

IF NEW.status = 'Accepted' THEN
SELECT COALESCE(SUM(quantity_received), 0) INTO v_received
FROM po_receipts
WHERE po_item_id = NEW.po_item_id AND status = 'Accepted';
IF v_received + NEW.quantity_received > v_ordered THEN
RAISE EXCEPTION 'Receipt exceeds the remaining quantity ordered for PO item %',
NEW.po_item_id;
END IF;
END IF;
RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: categories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.categories (
    category_id integer NOT NULL,
    category_name character varying(100) NOT NULL,
    description text
);


--
-- Name: categories_category_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.categories_category_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: categories_category_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.categories_category_id_seq OWNED BY public.categories.category_id;


--
-- Name: colors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.colors (
    color_id integer NOT NULL,
    color_name character varying(80) NOT NULL,
    hex_code character varying(7),
    CONSTRAINT colors_color_name_check CHECK ((btrim((color_name)::text) <> ''::text)),
    CONSTRAINT colors_hex_code_check CHECK (((hex_code IS NULL) OR ((hex_code)::text ~ '^#[0-9A-Fa-f]{6}$'::text)))
);


--
-- Name: colors_color_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.colors ALTER COLUMN color_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.colors_color_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: customer_addresses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_addresses (
    address_id integer NOT NULL,
    customer_auth_id uuid NOT NULL,
    label character varying(50) DEFAULT 'Home'::character varying NOT NULL,
    recipient_name character varying(120) NOT NULL,
    phone character varying(40) NOT NULL,
    province character varying(100) NOT NULL,
    city character varying(100) NOT NULL,
    barangay character varying(100) NOT NULL,
    street_address text NOT NULL,
    postal_code character varying(20),
    landmark character varying(160),
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: customer_addresses_address_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.customer_addresses ALTER COLUMN address_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.customer_addresses_address_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: customer_order_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_order_events (
    event_id integer NOT NULL,
    order_id integer NOT NULL,
    from_status text,
    to_status text NOT NULL,
    actor_type text NOT NULL,
    actor_staff_id uuid,
    actor_auth_id uuid,
    note character varying(300),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT customer_order_events_actor_type_check CHECK ((actor_type = ANY (ARRAY['customer'::text, 'staff'::text, 'system'::text])))
);


--
-- Name: customer_order_events_event_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.customer_order_events ALTER COLUMN event_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.customer_order_events_event_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: customer_order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_order_items (
    order_item_id integer NOT NULL,
    order_id integer NOT NULL,
    variant_id integer NOT NULL,
    product_name character varying(180) NOT NULL,
    sku character varying(120) NOT NULL,
    size character varying(80) NOT NULL,
    color character varying(80) NOT NULL,
    quantity integer NOT NULL,
    unit_price numeric(12,2) NOT NULL,
    size_system text,
    CONSTRAINT customer_order_items_quantity_check CHECK ((quantity > 0)),
    CONSTRAINT customer_order_items_size_system_check CHECK (((size_system IS NULL) OR (size_system = ANY (ARRAY['apparel_alpha'::text, 'apparel_us'::text, 'apparel_uk'::text, 'apparel_eu'::text, 'waist_inch'::text, 'footwear_us'::text, 'footwear_uk'::text, 'footwear_eu'::text, 'unspecified'::text, 'one_size'::text])))),
    CONSTRAINT customer_order_items_unit_price_check CHECK ((unit_price >= (0)::numeric))
);


--
-- Name: customer_order_items_order_item_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.customer_order_items ALTER COLUMN order_item_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.customer_order_items_order_item_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: customer_order_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.customer_order_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: customer_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_orders (
    order_id integer NOT NULL,
    order_number text DEFAULT ('TL-'::text || lpad((nextval('public.customer_order_number_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
    source text NOT NULL,
    external_reference character varying(120),
    customer_auth_id uuid,
    customer_name character varying(120) NOT NULL,
    customer_email text NOT NULL,
    customer_phone character varying(40) NOT NULL,
    recipient_name character varying(120) NOT NULL,
    shipping_phone character varying(40) NOT NULL,
    province character varying(100) NOT NULL,
    city character varying(100) NOT NULL,
    barangay character varying(100) NOT NULL,
    street_address text NOT NULL,
    postal_code character varying(20),
    landmark character varying(160),
    shipping_zone_id integer,
    shipping_fee numeric(12,2) DEFAULT 0 NOT NULL,
    subtotal numeric(12,2) NOT NULL,
    total_amount numeric(12,2) NOT NULL,
    payment_method text NOT NULL,
    payment_status text DEFAULT 'pending'::text NOT NULL,
    payment_reference character varying(160),
    courier_name character varying(120),
    tracking_number character varying(160),
    status text DEFAULT 'pending_review'::text NOT NULL,
    status_updated_at timestamp with time zone DEFAULT now() NOT NULL,
    delivered_at timestamp with time zone,
    cancellation_reason text,
    refund_amount numeric(12,2) DEFAULT 0 NOT NULL,
    refund_reference character varying(160),
    refunded_at timestamp with time zone,
    created_by uuid,
    accepted_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT customer_orders_check CHECK (((source <> 'website'::text) OR (customer_auth_id IS NOT NULL))),
    CONSTRAINT customer_orders_payment_method_check CHECK ((payment_method = ANY (ARRAY['cod'::text, 'gcash'::text, 'maya'::text, 'maribank'::text]))),
    CONSTRAINT customer_orders_payment_status_check CHECK ((payment_status = ANY (ARRAY['pending'::text, 'paid'::text, 'refund_due'::text, 'refunded'::text]))),
    CONSTRAINT customer_orders_refund_amount_check CHECK ((refund_amount >= (0)::numeric)),
    CONSTRAINT customer_orders_shipping_fee_check CHECK ((shipping_fee >= (0)::numeric)),
    CONSTRAINT customer_orders_source_check CHECK ((source = ANY (ARRAY['website'::text, 'tiktok-shop'::text]))),
    CONSTRAINT customer_orders_status_check CHECK ((status = ANY (ARRAY['pending_review'::text, 'accepted'::text, 'preparing'::text, 'in_transit'::text, 'delivered'::text, 'rejected'::text, 'cancelled'::text]))),
    CONSTRAINT customer_orders_subtotal_check CHECK ((subtotal >= (0)::numeric)),
    CONSTRAINT customer_orders_total_amount_check CHECK ((total_amount >= (0)::numeric))
);


--
-- Name: customer_orders_order_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.customer_orders ALTER COLUMN order_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.customer_orders_order_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: customer_profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_profiles (
    auth_id uuid NOT NULL,
    email text NOT NULL,
    full_name character varying(120) NOT NULL,
    phone character varying(40) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: customer_return_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_return_items (
    return_item_id integer NOT NULL,
    return_id integer NOT NULL,
    order_item_id integer NOT NULL,
    quantity_requested integer NOT NULL,
    quantity_approved integer DEFAULT 0 NOT NULL,
    quantity_received integer DEFAULT 0 NOT NULL,
    quantity_resalable integer DEFAULT 0 NOT NULL,
    condition_notes character varying(500),
    CONSTRAINT customer_return_items_check CHECK ((quantity_received <= quantity_approved)),
    CONSTRAINT customer_return_items_check1 CHECK ((quantity_resalable <= quantity_received)),
    CONSTRAINT customer_return_items_quantity_approved_check CHECK ((quantity_approved >= 0)),
    CONSTRAINT customer_return_items_quantity_received_check CHECK ((quantity_received >= 0)),
    CONSTRAINT customer_return_items_quantity_requested_check CHECK ((quantity_requested > 0)),
    CONSTRAINT customer_return_items_quantity_resalable_check CHECK ((quantity_resalable >= 0))
);


--
-- Name: customer_return_items_return_item_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.customer_return_items ALTER COLUMN return_item_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.customer_return_items_return_item_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: customer_return_number_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.customer_return_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: customer_return_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_return_requests (
    return_id integer NOT NULL,
    return_number text DEFAULT ('RT-'::text || lpad((nextval('public.customer_return_number_seq'::regclass))::text, 6, '0'::text)) NOT NULL,
    order_id integer NOT NULL,
    status text DEFAULT 'pending_review'::text NOT NULL,
    reason text NOT NULL,
    decision_note text,
    requested_by uuid NOT NULL,
    decision_by uuid,
    refunded_by uuid,
    refund_amount numeric(12,2) DEFAULT 0 NOT NULL,
    refund_reference character varying(160),
    requested_at timestamp with time zone DEFAULT now() NOT NULL,
    decided_at timestamp with time zone,
    refunded_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT customer_return_requests_refund_amount_check CHECK ((refund_amount >= (0)::numeric)),
    CONSTRAINT customer_return_requests_status_check CHECK ((status = ANY (ARRAY['pending_review'::text, 'approved'::text, 'declined'::text, 'partially_received'::text, 'awaiting_refund'::text, 'refunded'::text])))
);


--
-- Name: customer_return_requests_return_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.customer_return_requests ALTER COLUMN return_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.customer_return_requests_return_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: customer_wishlists; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.customer_wishlists (
    customer_auth_id uuid NOT NULL,
    product_id integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: inventory; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventory (
    inventory_id integer NOT NULL,
    variant_id integer NOT NULL,
    quantity_on_hand integer DEFAULT 0 NOT NULL,
    reorder_point integer DEFAULT 10 NOT NULL,
    safety_stock integer DEFAULT 5 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT inventory_quantity_on_hand_check CHECK ((quantity_on_hand >= 0)),
    CONSTRAINT inventory_reorder_point_check CHECK ((reorder_point >= 0)),
    CONSTRAINT inventory_safety_stock_check CHECK ((safety_stock >= 0))
);


--
-- Name: inventory_inventory_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.inventory_inventory_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: inventory_inventory_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.inventory_inventory_id_seq OWNED BY public.inventory.inventory_id;


--
-- Name: inventory_transactions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.inventory_transactions (
    transaction_id integer NOT NULL,
    variant_id integer NOT NULL,
    user_id uuid,
    transaction_type character varying(30) NOT NULL,
    quantity integer NOT NULL,
    remarks text,
    transaction_date timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT inventory_transactions_check CHECK (((((transaction_type)::text = 'SALE'::text) AND (quantity < 0)) OR (((transaction_type)::text = ANY ((ARRAY['CANCELLATION'::character varying, 'RETURN'::character varying, 'RECEIPT'::character varying])::text[])) AND (quantity > 0)) OR (((transaction_type)::text = 'ADJUSTMENT'::text) AND (quantity <> 0)))),
    CONSTRAINT inventory_transactions_transaction_type_check CHECK (((transaction_type)::text = ANY ((ARRAY['SALE'::character varying, 'CANCELLATION'::character varying, 'RETURN'::character varying, 'RECEIPT'::character varying, 'ADJUSTMENT'::character varying])::text[])))
);


--
-- Name: inventory_transactions_transaction_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.inventory_transactions_transaction_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: inventory_transactions_transaction_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.inventory_transactions_transaction_id_seq OWNED BY public.inventory_transactions.transaction_id;


--
-- Name: product_variants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_variants (
    variant_id integer NOT NULL,
    product_id integer NOT NULL,
    sku character varying(50) NOT NULL,
    size character varying(30) NOT NULL,
    color character varying(50) NOT NULL,
    price numeric(10,2) NOT NULL,
    cost numeric(10,2) DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    product_size_id integer NOT NULL,
    color_id integer NOT NULL,
    CONSTRAINT product_variants_cost_check CHECK ((cost >= (0)::numeric)),
    CONSTRAINT product_variants_price_check CHECK ((price >= (0)::numeric))
);


--
-- Name: products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.products (
    product_id integer NOT NULL,
    category_id integer NOT NULL,
    product_name character varying(150) NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    image_url text,
    audience text,
    supplier_id integer,
    CONSTRAINT products_audience_allowed CHECK (((audience IS NULL) OR (audience = ANY (ARRAY['women'::text, 'men'::text, 'unisex'::text]))))
);


--
-- Name: supplier_products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.supplier_products (
    supplier_product_id integer NOT NULL,
    supplier_id integer NOT NULL,
    variant_id integer NOT NULL,
    supplier_sku character varying(50),
    unit_cost numeric(10,2) NOT NULL,
    CONSTRAINT supplier_products_unit_cost_check CHECK ((unit_cost >= (0)::numeric))
);


--
-- Name: suppliers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.suppliers (
    supplier_id integer NOT NULL,
    supplier_name character varying(150) NOT NULL,
    contact_person character varying(100),
    contact_details character varying(150) NOT NULL,
    lead_time_days integer DEFAULT 7 NOT NULL,
    status character varying(20) DEFAULT 'Active'::character varying NOT NULL,
    CONSTRAINT suppliers_lead_time_days_check CHECK ((lead_time_days >= 0)),
    CONSTRAINT suppliers_status_check CHECK (((status)::text = ANY ((ARRAY['Active'::character varying, 'Inactive'::character varying])::text[])))
);


--
-- Name: low_stock_alerts; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.low_stock_alerts WITH (security_invoker='true') AS
 SELECT pv.variant_id,
    pv.sku,
    p.product_name,
    c.category_name,
    pv.size,
    pv.color,
    i.quantity_on_hand,
    i.reorder_point,
    i.safety_stock,
    GREATEST(((i.reorder_point + i.safety_stock) - i.quantity_on_hand), 1) AS suggested_order_qty,
    recommended.supplier_id,
    recommended.supplier_name,
    recommended.unit_cost AS suggested_supplier_unit_cost,
    recommended.lead_time_days AS suggested_supplier_lead_time_days
   FROM ((((public.product_variants pv
     JOIN public.products p ON ((p.product_id = pv.product_id)))
     JOIN public.categories c ON ((c.category_id = p.category_id)))
     JOIN public.inventory i ON ((i.variant_id = pv.variant_id)))
     LEFT JOIN LATERAL ( SELECT s.supplier_id,
            s.supplier_name,
            sp.unit_cost,
            s.lead_time_days
           FROM (public.supplier_products sp
             JOIN public.suppliers s ON ((s.supplier_id = sp.supplier_id)))
          WHERE ((sp.variant_id = pv.variant_id) AND ((s.status)::text = 'Active'::text))
          ORDER BY sp.unit_cost, s.lead_time_days, s.supplier_id
         LIMIT 1) recommended ON (true))
  WHERE (i.quantity_on_hand <= i.reorder_point);


--
-- Name: operations_notification_reads; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.operations_notification_reads (
    notification_id integer NOT NULL,
    user_id uuid NOT NULL,
    read_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: operations_notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.operations_notifications (
    notification_id integer NOT NULL,
    target_roles text[] NOT NULL,
    title character varying(140) NOT NULL,
    message character varying(300) NOT NULL,
    entity_type text NOT NULL,
    entity_id integer NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT operations_notifications_entity_type_check CHECK ((entity_type = ANY (ARRAY['customer_order'::text, 'purchase_order'::text, 'return'::text])))
);


--
-- Name: operations_notifications_notification_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.operations_notifications ALTER COLUMN notification_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.operations_notifications_notification_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: po_receipts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.po_receipts (
    receipt_id integer NOT NULL,
    po_item_id integer NOT NULL,
    received_by uuid,
    quantity_received integer NOT NULL,
    received_date timestamp with time zone DEFAULT now() NOT NULL,
    status character varying(20) DEFAULT 'Accepted'::character varying NOT NULL,
    CONSTRAINT po_receipts_quantity_received_check CHECK ((quantity_received > 0)),
    CONSTRAINT po_receipts_status_check CHECK (((status)::text = ANY ((ARRAY['Accepted'::character varying, 'Rejected'::character varying])::text[])))
);


--
-- Name: po_receipts_receipt_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.po_receipts_receipt_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: po_receipts_receipt_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.po_receipts_receipt_id_seq OWNED BY public.po_receipts.receipt_id;


--
-- Name: product_images; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_images (
    product_image_id integer NOT NULL,
    product_id integer NOT NULL,
    public_url text,
    storage_path text NOT NULL,
    alt_text character varying(180) NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    variant_id integer,
    CONSTRAINT product_images_sort_order_check CHECK ((sort_order >= 0))
);


--
-- Name: product_images_product_image_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.product_images ALTER COLUMN product_image_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.product_images_product_image_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: product_size_equivalents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_size_equivalents (
    product_size_id integer NOT NULL,
    size_system text NOT NULL,
    size_id integer NOT NULL
);


--
-- Name: product_sizes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.product_sizes (
    product_size_id integer NOT NULL,
    product_id integer NOT NULL,
    size_id integer NOT NULL
);


--
-- Name: product_sizes_product_size_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.product_sizes ALTER COLUMN product_size_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.product_sizes_product_size_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: product_variants_variant_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.product_variants_variant_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: product_variants_variant_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.product_variants_variant_id_seq OWNED BY public.product_variants.variant_id;


--
-- Name: products_product_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.products_product_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: products_product_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.products_product_id_seq OWNED BY public.products.product_id;


--
-- Name: purchase_order_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.purchase_order_items (
    po_item_id integer NOT NULL,
    purchase_order_id integer NOT NULL,
    variant_id integer NOT NULL,
    quantity_ordered integer NOT NULL,
    unit_cost numeric(10,2) NOT NULL,
    CONSTRAINT purchase_order_items_quantity_ordered_check CHECK ((quantity_ordered > 0)),
    CONSTRAINT purchase_order_items_unit_cost_check CHECK ((unit_cost >= (0)::numeric))
);


--
-- Name: purchase_order_items_po_item_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.purchase_order_items_po_item_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: purchase_order_items_po_item_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.purchase_order_items_po_item_id_seq OWNED BY public.purchase_order_items.po_item_id;


--
-- Name: purchase_orders; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.purchase_orders (
    purchase_order_id integer NOT NULL,
    po_number character varying(50) NOT NULL,
    supplier_id integer NOT NULL,
    created_by uuid,
    approved_by uuid,
    order_date timestamp with time zone DEFAULT now() NOT NULL,
    status character varying(30) DEFAULT 'Draft'::character varying NOT NULL,
    CONSTRAINT purchase_orders_status_check CHECK (((status)::text = ANY ((ARRAY['Draft'::character varying, 'Pending Approval'::character varying, 'Approved'::character varying, 'Rejected'::character varying, 'Sent'::character varying, 'Ordered'::character varying, 'Partially Received'::character varying, 'Received'::character varying, 'Cancelled'::character varying])::text[])))
);


--
-- Name: purchase_orders_purchase_order_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.purchase_orders_purchase_order_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: purchase_orders_purchase_order_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.purchase_orders_purchase_order_id_seq OWNED BY public.purchase_orders.purchase_order_id;


--
-- Name: sale_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sale_items (
    sale_item_id integer NOT NULL,
    sale_id integer NOT NULL,
    variant_id integer NOT NULL,
    quantity integer NOT NULL,
    unit_price numeric(10,2) NOT NULL,
    CONSTRAINT sale_items_quantity_check CHECK ((quantity > 0)),
    CONSTRAINT sale_items_unit_price_check CHECK ((unit_price >= (0)::numeric))
);


--
-- Name: sale_items_sale_item_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sale_items_sale_item_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sale_items_sale_item_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sale_items_sale_item_id_seq OWNED BY public.sale_items.sale_item_id;


--
-- Name: sales; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sales (
    sale_id integer NOT NULL,
    order_reference character varying(50) NOT NULL,
    channel character varying(50) DEFAULT 'Online Store'::character varying NOT NULL,
    user_id uuid,
    sale_date timestamp with time zone DEFAULT now() NOT NULL,
    total_amount numeric(10,2) DEFAULT 0 NOT NULL,
    status character varying(20) DEFAULT 'Completed'::character varying NOT NULL,
    CONSTRAINT sales_status_check CHECK (((status)::text = ANY ((ARRAY['Completed'::character varying, 'Partially Returned'::character varying, 'Returned'::character varying, 'Cancelled'::character varying])::text[]))),
    CONSTRAINT sales_total_amount_check CHECK ((total_amount >= (0)::numeric))
);


--
-- Name: sales_sale_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sales_sale_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sales_sale_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sales_sale_id_seq OWNED BY public.sales.sale_id;


--
-- Name: shipping_zone_provinces; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipping_zone_provinces (
    province_key text NOT NULL,
    province_name character varying(100) NOT NULL,
    zone_id integer NOT NULL
);


--
-- Name: shipping_zones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipping_zones (
    zone_id integer NOT NULL,
    zone_name character varying(100) NOT NULL,
    shipping_fee numeric(12,2),
    active boolean DEFAULT true NOT NULL,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT shipping_zones_shipping_fee_check CHECK (((shipping_fee IS NULL) OR (shipping_fee >= (0)::numeric)))
);


--
-- Name: shipping_zones_zone_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.shipping_zones ALTER COLUMN zone_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.shipping_zones_zone_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: sizes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sizes (
    size_id integer NOT NULL,
    size_system text NOT NULL,
    size_name character varying(80) NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    CONSTRAINT sizes_size_name_check CHECK ((btrim((size_name)::text) <> ''::text)),
    CONSTRAINT sizes_size_system_check CHECK ((size_system = ANY (ARRAY['apparel_alpha'::text, 'apparel_us'::text, 'apparel_uk'::text, 'apparel_eu'::text, 'waist_inch'::text, 'footwear_us'::text, 'footwear_uk'::text, 'footwear_eu'::text, 'unspecified'::text, 'one_size'::text])))
);


--
-- Name: sizes_size_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.sizes ALTER COLUMN size_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.sizes_size_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: supplier_products_supplier_product_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.supplier_products_supplier_product_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: supplier_products_supplier_product_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.supplier_products_supplier_product_id_seq OWNED BY public.supplier_products.supplier_product_id;


--
-- Name: suppliers_supplier_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.suppliers_supplier_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: suppliers_supplier_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.suppliers_supplier_id_seq OWNED BY public.suppliers.supplier_id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    user_id uuid DEFAULT gen_random_uuid() NOT NULL,
    auth_id uuid,
    username character varying(50) NOT NULL,
    name character varying(100) NOT NULL,
    email character varying(100) NOT NULL,
    role character varying(30) NOT NULL,
    status character varying(20) DEFAULT 'Active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT users_role_check CHECK (((role)::text = ANY ((ARRAY['Administrator'::character varying, 'Inventory Staff'::character varying, 'Sales Staff'::character varying, 'Procurement Staff'::character varying, 'Manager'::character varying, 'Production Staff'::character varying])::text[]))),
    CONSTRAINT users_status_check CHECK (((status)::text = ANY ((ARRAY['Active'::character varying, 'Inactive'::character varying])::text[])))
);


--
-- Name: warehouses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.warehouses (
    warehouse_id integer NOT NULL,
    warehouse_code text NOT NULL,
    warehouse_name text NOT NULL,
    address text,
    contact_person text,
    contact_phone text,
    is_default boolean DEFAULT false NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: warehouses_warehouse_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.warehouses ALTER COLUMN warehouse_id ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME public.warehouses_warehouse_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: categories category_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories ALTER COLUMN category_id SET DEFAULT nextval('public.categories_category_id_seq'::regclass);


--
-- Name: inventory inventory_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory ALTER COLUMN inventory_id SET DEFAULT nextval('public.inventory_inventory_id_seq'::regclass);


--
-- Name: inventory_transactions transaction_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_transactions ALTER COLUMN transaction_id SET DEFAULT nextval('public.inventory_transactions_transaction_id_seq'::regclass);


--
-- Name: po_receipts receipt_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.po_receipts ALTER COLUMN receipt_id SET DEFAULT nextval('public.po_receipts_receipt_id_seq'::regclass);


--
-- Name: product_variants variant_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants ALTER COLUMN variant_id SET DEFAULT nextval('public.product_variants_variant_id_seq'::regclass);


--
-- Name: products product_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products ALTER COLUMN product_id SET DEFAULT nextval('public.products_product_id_seq'::regclass);


--
-- Name: purchase_order_items po_item_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_order_items ALTER COLUMN po_item_id SET DEFAULT nextval('public.purchase_order_items_po_item_id_seq'::regclass);


--
-- Name: purchase_orders purchase_order_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders ALTER COLUMN purchase_order_id SET DEFAULT nextval('public.purchase_orders_purchase_order_id_seq'::regclass);


--
-- Name: sale_items sale_item_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_items ALTER COLUMN sale_item_id SET DEFAULT nextval('public.sale_items_sale_item_id_seq'::regclass);


--
-- Name: sales sale_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales ALTER COLUMN sale_id SET DEFAULT nextval('public.sales_sale_id_seq'::regclass);


--
-- Name: supplier_products supplier_product_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_products ALTER COLUMN supplier_product_id SET DEFAULT nextval('public.supplier_products_supplier_product_id_seq'::regclass);


--
-- Name: suppliers supplier_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suppliers ALTER COLUMN supplier_id SET DEFAULT nextval('public.suppliers_supplier_id_seq'::regclass);


--
-- Name: categories categories_category_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_category_name_key UNIQUE (category_name);


--
-- Name: categories categories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (category_id);


--
-- Name: colors colors_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.colors
    ADD CONSTRAINT colors_pkey PRIMARY KEY (color_id);


--
-- Name: customer_addresses customer_addresses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_pkey PRIMARY KEY (address_id);


--
-- Name: customer_order_events customer_order_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_events
    ADD CONSTRAINT customer_order_events_pkey PRIMARY KEY (event_id);


--
-- Name: customer_order_items customer_order_items_order_id_variant_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_items
    ADD CONSTRAINT customer_order_items_order_id_variant_id_key UNIQUE (order_id, variant_id);


--
-- Name: customer_order_items customer_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_items
    ADD CONSTRAINT customer_order_items_pkey PRIMARY KEY (order_item_id);


--
-- Name: customer_orders customer_orders_order_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_order_number_key UNIQUE (order_number);


--
-- Name: customer_orders customer_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_pkey PRIMARY KEY (order_id);


--
-- Name: customer_profiles customer_profiles_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_profiles
    ADD CONSTRAINT customer_profiles_email_key UNIQUE (email);


--
-- Name: customer_profiles customer_profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_profiles
    ADD CONSTRAINT customer_profiles_pkey PRIMARY KEY (auth_id);


--
-- Name: customer_return_items customer_return_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_return_items
    ADD CONSTRAINT customer_return_items_pkey PRIMARY KEY (return_item_id);


--
-- Name: customer_return_items customer_return_items_return_id_order_item_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_return_items
    ADD CONSTRAINT customer_return_items_return_id_order_item_id_key UNIQUE (return_id, order_item_id);


--
-- Name: customer_return_requests customer_return_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_return_requests
    ADD CONSTRAINT customer_return_requests_pkey PRIMARY KEY (return_id);


--
-- Name: customer_return_requests customer_return_requests_return_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_return_requests
    ADD CONSTRAINT customer_return_requests_return_number_key UNIQUE (return_number);


--
-- Name: customer_wishlists customer_wishlists_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_wishlists
    ADD CONSTRAINT customer_wishlists_pkey PRIMARY KEY (customer_auth_id, product_id);


--
-- Name: inventory inventory_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory
    ADD CONSTRAINT inventory_pkey PRIMARY KEY (inventory_id);


--
-- Name: inventory_transactions inventory_transactions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_transactions
    ADD CONSTRAINT inventory_transactions_pkey PRIMARY KEY (transaction_id);


--
-- Name: inventory inventory_variant_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory
    ADD CONSTRAINT inventory_variant_id_key UNIQUE (variant_id);


--
-- Name: operations_notification_reads operations_notification_reads_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.operations_notification_reads
    ADD CONSTRAINT operations_notification_reads_pkey PRIMARY KEY (notification_id, user_id);


--
-- Name: operations_notifications operations_notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.operations_notifications
    ADD CONSTRAINT operations_notifications_pkey PRIMARY KEY (notification_id);


--
-- Name: po_receipts po_receipts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.po_receipts
    ADD CONSTRAINT po_receipts_pkey PRIMARY KEY (receipt_id);


--
-- Name: product_images product_images_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_images
    ADD CONSTRAINT product_images_pkey PRIMARY KEY (product_image_id);


--
-- Name: product_images product_images_storage_path_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_images
    ADD CONSTRAINT product_images_storage_path_key UNIQUE (storage_path);


--
-- Name: product_size_equivalents product_size_equivalents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_size_equivalents
    ADD CONSTRAINT product_size_equivalents_pkey PRIMARY KEY (product_size_id, size_system);


--
-- Name: product_sizes product_sizes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_sizes
    ADD CONSTRAINT product_sizes_pkey PRIMARY KEY (product_size_id);


--
-- Name: product_sizes product_sizes_product_id_size_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_sizes
    ADD CONSTRAINT product_sizes_product_id_size_id_key UNIQUE (product_id, size_id);


--
-- Name: product_variants product_variants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_pkey PRIMARY KEY (variant_id);


--
-- Name: product_variants product_variants_product_id_size_color_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_product_id_size_color_key UNIQUE (product_id, size, color);


--
-- Name: product_variants product_variants_product_size_color_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_product_size_color_key UNIQUE (product_size_id, color_id);


--
-- Name: product_variants product_variants_sku_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_sku_key UNIQUE (sku);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (product_id);


--
-- Name: purchase_order_items purchase_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_pkey PRIMARY KEY (po_item_id);


--
-- Name: purchase_orders purchase_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_pkey PRIMARY KEY (purchase_order_id);


--
-- Name: purchase_orders purchase_orders_po_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_po_number_key UNIQUE (po_number);


--
-- Name: sale_items sale_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_pkey PRIMARY KEY (sale_item_id);


--
-- Name: sales sales_order_reference_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_order_reference_key UNIQUE (order_reference);


--
-- Name: sales sales_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_pkey PRIMARY KEY (sale_id);


--
-- Name: shipping_zone_provinces shipping_zone_provinces_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_zone_provinces
    ADD CONSTRAINT shipping_zone_provinces_pkey PRIMARY KEY (province_key);


--
-- Name: shipping_zones shipping_zones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_zones
    ADD CONSTRAINT shipping_zones_pkey PRIMARY KEY (zone_id);


--
-- Name: sizes sizes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sizes
    ADD CONSTRAINT sizes_pkey PRIMARY KEY (size_id);


--
-- Name: sizes sizes_size_id_size_system_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sizes
    ADD CONSTRAINT sizes_size_id_size_system_key UNIQUE (size_id, size_system);


--
-- Name: supplier_products supplier_products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_products
    ADD CONSTRAINT supplier_products_pkey PRIMARY KEY (supplier_product_id);


--
-- Name: supplier_products supplier_products_supplier_id_variant_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_products
    ADD CONSTRAINT supplier_products_supplier_id_variant_id_key UNIQUE (supplier_id, variant_id);


--
-- Name: suppliers suppliers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT suppliers_pkey PRIMARY KEY (supplier_id);


--
-- Name: users users_auth_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_auth_id_key UNIQUE (auth_id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (user_id);


--
-- Name: users users_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_key UNIQUE (username);


--
-- Name: warehouses warehouses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_pkey PRIMARY KEY (warehouse_id);


--
-- Name: warehouses warehouses_warehouse_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_warehouse_code_key UNIQUE (warehouse_code);


--
-- Name: colors_name_unique_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX colors_name_unique_idx ON public.colors USING btree (lower(btrim((color_name)::text)));


--
-- Name: customer_addresses_one_default; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX customer_addresses_one_default ON public.customer_addresses USING btree (customer_auth_id) WHERE is_default;


--
-- Name: customer_order_events_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_order_events_order_idx ON public.customer_order_events USING btree (order_id, created_at);


--
-- Name: customer_order_items_variant_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_order_items_variant_idx ON public.customer_order_items USING btree (variant_id, order_id);


--
-- Name: customer_orders_active_reservations_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_orders_active_reservations_idx ON public.customer_orders USING btree (status) WHERE (status = ANY (ARRAY['pending_review'::text, 'accepted'::text, 'preparing'::text]));


--
-- Name: customer_orders_customer_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_orders_customer_created_idx ON public.customer_orders USING btree (customer_auth_id, created_at DESC);


--
-- Name: customer_orders_status_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_orders_status_created_idx ON public.customer_orders USING btree (status, created_at DESC);


--
-- Name: customer_return_items_order_item_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_return_items_order_item_idx ON public.customer_return_items USING btree (order_item_id, return_id);


--
-- Name: customer_return_requests_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_return_requests_order_idx ON public.customer_return_requests USING btree (order_id, requested_at DESC);


--
-- Name: customer_return_requests_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_return_requests_status_idx ON public.customer_return_requests USING btree (status, requested_at DESC);


--
-- Name: customer_wishlists_product_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX customer_wishlists_product_idx ON public.customer_wishlists USING btree (product_id, customer_auth_id);


--
-- Name: operations_notifications_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX operations_notifications_created_idx ON public.operations_notifications USING btree (created_at DESC);


--
-- Name: product_images_product_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX product_images_product_order_idx ON public.product_images USING btree (product_id, sort_order, product_image_id);


--
-- Name: product_images_variant_order_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX product_images_variant_order_idx ON public.product_images USING btree (variant_id, sort_order, product_image_id) WHERE (variant_id IS NOT NULL);


--
-- Name: product_size_equivalents_size_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX product_size_equivalents_size_idx ON public.product_size_equivalents USING btree (size_id);


--
-- Name: product_sizes_product_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX product_sizes_product_idx ON public.product_sizes USING btree (product_id, size_id);


--
-- Name: products_supplier_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX products_supplier_id_idx ON public.products USING btree (supplier_id);


--
-- Name: sales_sale_date_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sales_sale_date_id_idx ON public.sales USING btree (sale_date DESC, sale_id DESC);


--
-- Name: shipping_zone_provinces_zone_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX shipping_zone_provinces_zone_idx ON public.shipping_zone_provinces USING btree (zone_id);


--
-- Name: shipping_zones_name_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX shipping_zones_name_unique ON public.shipping_zones USING btree (lower((zone_name)::text));


--
-- Name: sizes_system_name_unique_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX sizes_system_name_unique_idx ON public.sizes USING btree (size_system, lower(btrim((size_name)::text)));


--
-- Name: warehouses_single_default_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX warehouses_single_default_idx ON public.warehouses USING btree (is_default) WHERE is_default;


--
-- Name: inventory_transactions trigger_apply_inventory_transaction; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_apply_inventory_transaction BEFORE INSERT ON public.inventory_transactions FOR EACH ROW EXECUTE FUNCTION public.apply_inventory_transaction();


--
-- Name: po_receipts trigger_apply_po_receipt; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_apply_po_receipt AFTER INSERT ON public.po_receipts FOR EACH ROW EXECUTE FUNCTION public.apply_po_receipt();


--
-- Name: product_variants trigger_create_inventory; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_create_inventory AFTER INSERT ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.create_inventory_for_variant();


--
-- Name: inventory trigger_prevent_direct_stock_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_prevent_direct_stock_update BEFORE UPDATE OF quantity_on_hand ON public.inventory FOR EACH ROW EXECUTE FUNCTION public.prevent_direct_stock_update();


--
-- Name: inventory_transactions trigger_prevent_inventory_transaction_edit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_prevent_inventory_transaction_edit BEFORE DELETE OR UPDATE ON public.inventory_transactions FOR EACH ROW EXECUTE FUNCTION public.prevent_ledger_edit();


--
-- Name: po_receipts trigger_prevent_receipt_edit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_prevent_receipt_edit BEFORE DELETE OR UPDATE ON public.po_receipts FOR EACH ROW EXECUTE FUNCTION public.prevent_ledger_edit();


--
-- Name: purchase_order_items trigger_prevent_received_po_item_edit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_prevent_received_po_item_edit BEFORE DELETE OR UPDATE ON public.purchase_order_items FOR EACH ROW EXECUTE FUNCTION public.prevent_received_po_item_edit();


--
-- Name: sale_items trigger_prevent_sale_item_edit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_prevent_sale_item_edit BEFORE DELETE OR UPDATE ON public.sale_items FOR EACH ROW EXECUTE FUNCTION public.prevent_ledger_edit();


--
-- Name: sale_items trigger_record_sale_item; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_record_sale_item AFTER INSERT ON public.sale_items FOR EACH ROW EXECUTE FUNCTION public.record_sale_item_transaction();


--
-- Name: sales trigger_restore_sale_stock; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_restore_sale_stock AFTER UPDATE OF status ON public.sales FOR EACH ROW EXECUTE FUNCTION public.restore_stock_for_cancelled_or_returned_sale();


--
-- Name: po_receipts trigger_validate_po_receipt; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_validate_po_receipt BEFORE INSERT ON public.po_receipts FOR EACH ROW EXECUTE FUNCTION public.validate_po_receipt();


--
-- Name: customer_addresses customer_addresses_customer_auth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_addresses
    ADD CONSTRAINT customer_addresses_customer_auth_id_fkey FOREIGN KEY (customer_auth_id) REFERENCES public.customer_profiles(auth_id) ON DELETE CASCADE;


--
-- Name: customer_order_events customer_order_events_actor_auth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_events
    ADD CONSTRAINT customer_order_events_actor_auth_id_fkey FOREIGN KEY (actor_auth_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: customer_order_events customer_order_events_actor_staff_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_events
    ADD CONSTRAINT customer_order_events_actor_staff_id_fkey FOREIGN KEY (actor_staff_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: customer_order_events customer_order_events_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_events
    ADD CONSTRAINT customer_order_events_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.customer_orders(order_id) ON DELETE RESTRICT;


--
-- Name: customer_order_items customer_order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_items
    ADD CONSTRAINT customer_order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.customer_orders(order_id) ON DELETE RESTRICT;


--
-- Name: customer_order_items customer_order_items_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_order_items
    ADD CONSTRAINT customer_order_items_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(variant_id) ON DELETE RESTRICT;


--
-- Name: customer_orders customer_orders_accepted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_accepted_by_fkey FOREIGN KEY (accepted_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: customer_orders customer_orders_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: customer_orders customer_orders_customer_auth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_customer_auth_id_fkey FOREIGN KEY (customer_auth_id) REFERENCES public.customer_profiles(auth_id) ON DELETE SET NULL;


--
-- Name: customer_orders customer_orders_shipping_zone_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_orders
    ADD CONSTRAINT customer_orders_shipping_zone_id_fkey FOREIGN KEY (shipping_zone_id) REFERENCES public.shipping_zones(zone_id) ON DELETE RESTRICT;


--
-- Name: customer_profiles customer_profiles_auth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_profiles
    ADD CONSTRAINT customer_profiles_auth_id_fkey FOREIGN KEY (auth_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: customer_return_items customer_return_items_order_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_return_items
    ADD CONSTRAINT customer_return_items_order_item_id_fkey FOREIGN KEY (order_item_id) REFERENCES public.customer_order_items(order_item_id) ON DELETE RESTRICT;


--
-- Name: customer_return_items customer_return_items_return_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_return_items
    ADD CONSTRAINT customer_return_items_return_id_fkey FOREIGN KEY (return_id) REFERENCES public.customer_return_requests(return_id) ON DELETE RESTRICT;


--
-- Name: customer_return_requests customer_return_requests_decision_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_return_requests
    ADD CONSTRAINT customer_return_requests_decision_by_fkey FOREIGN KEY (decision_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: customer_return_requests customer_return_requests_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_return_requests
    ADD CONSTRAINT customer_return_requests_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.customer_orders(order_id) ON DELETE RESTRICT;


--
-- Name: customer_return_requests customer_return_requests_refunded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_return_requests
    ADD CONSTRAINT customer_return_requests_refunded_by_fkey FOREIGN KEY (refunded_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: customer_return_requests customer_return_requests_requested_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_return_requests
    ADD CONSTRAINT customer_return_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.users(user_id) ON DELETE RESTRICT;


--
-- Name: customer_wishlists customer_wishlists_customer_auth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_wishlists
    ADD CONSTRAINT customer_wishlists_customer_auth_id_fkey FOREIGN KEY (customer_auth_id) REFERENCES public.customer_profiles(auth_id) ON DELETE CASCADE;


--
-- Name: customer_wishlists customer_wishlists_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.customer_wishlists
    ADD CONSTRAINT customer_wishlists_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(product_id) ON DELETE CASCADE;


--
-- Name: inventory_transactions inventory_transactions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_transactions
    ADD CONSTRAINT inventory_transactions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: inventory_transactions inventory_transactions_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory_transactions
    ADD CONSTRAINT inventory_transactions_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(variant_id) ON DELETE RESTRICT;


--
-- Name: inventory inventory_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.inventory
    ADD CONSTRAINT inventory_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(variant_id) ON DELETE CASCADE;


--
-- Name: operations_notification_reads operations_notification_reads_notification_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.operations_notification_reads
    ADD CONSTRAINT operations_notification_reads_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.operations_notifications(notification_id) ON DELETE CASCADE;


--
-- Name: operations_notification_reads operations_notification_reads_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.operations_notification_reads
    ADD CONSTRAINT operations_notification_reads_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: operations_notifications operations_notifications_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.operations_notifications
    ADD CONSTRAINT operations_notifications_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: po_receipts po_receipts_po_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.po_receipts
    ADD CONSTRAINT po_receipts_po_item_id_fkey FOREIGN KEY (po_item_id) REFERENCES public.purchase_order_items(po_item_id) ON DELETE RESTRICT;


--
-- Name: po_receipts po_receipts_received_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.po_receipts
    ADD CONSTRAINT po_receipts_received_by_fkey FOREIGN KEY (received_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: product_images product_images_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_images
    ADD CONSTRAINT product_images_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(product_id) ON DELETE CASCADE;


--
-- Name: product_images product_images_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_images
    ADD CONSTRAINT product_images_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(variant_id) ON DELETE CASCADE;


--
-- Name: product_size_equivalents product_size_equivalents_product_size_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_size_equivalents
    ADD CONSTRAINT product_size_equivalents_product_size_id_fkey FOREIGN KEY (product_size_id) REFERENCES public.product_sizes(product_size_id) ON DELETE CASCADE;


--
-- Name: product_size_equivalents product_size_equivalents_size_id_size_system_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_size_equivalents
    ADD CONSTRAINT product_size_equivalents_size_id_size_system_fkey FOREIGN KEY (size_id, size_system) REFERENCES public.sizes(size_id, size_system) ON DELETE RESTRICT;


--
-- Name: product_sizes product_sizes_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_sizes
    ADD CONSTRAINT product_sizes_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(product_id) ON DELETE RESTRICT;


--
-- Name: product_sizes product_sizes_size_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_sizes
    ADD CONSTRAINT product_sizes_size_id_fkey FOREIGN KEY (size_id) REFERENCES public.sizes(size_id) ON DELETE RESTRICT;


--
-- Name: product_variants product_variants_color_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_color_id_fkey FOREIGN KEY (color_id) REFERENCES public.colors(color_id) ON DELETE RESTRICT;


--
-- Name: product_variants product_variants_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(product_id) ON DELETE CASCADE;


--
-- Name: product_variants product_variants_product_size_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.product_variants
    ADD CONSTRAINT product_variants_product_size_id_fkey FOREIGN KEY (product_size_id) REFERENCES public.product_sizes(product_size_id) ON DELETE RESTRICT;


--
-- Name: products products_category_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(category_id) ON DELETE RESTRICT;


--
-- Name: products products_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(supplier_id) ON DELETE RESTRICT;


--
-- Name: purchase_order_items purchase_order_items_purchase_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_purchase_order_id_fkey FOREIGN KEY (purchase_order_id) REFERENCES public.purchase_orders(purchase_order_id) ON DELETE CASCADE;


--
-- Name: purchase_order_items purchase_order_items_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(variant_id) ON DELETE RESTRICT;


--
-- Name: purchase_orders purchase_orders_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: purchase_orders purchase_orders_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: purchase_orders purchase_orders_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(supplier_id) ON DELETE RESTRICT;


--
-- Name: sale_items sale_items_sale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(sale_id) ON DELETE RESTRICT;


--
-- Name: sale_items sale_items_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(variant_id) ON DELETE RESTRICT;


--
-- Name: sales sales_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: shipping_zone_provinces shipping_zone_provinces_zone_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_zone_provinces
    ADD CONSTRAINT shipping_zone_provinces_zone_id_fkey FOREIGN KEY (zone_id) REFERENCES public.shipping_zones(zone_id) ON DELETE CASCADE;


--
-- Name: shipping_zones shipping_zones_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipping_zones
    ADD CONSTRAINT shipping_zones_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: supplier_products supplier_products_supplier_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_products
    ADD CONSTRAINT supplier_products_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(supplier_id) ON DELETE CASCADE;


--
-- Name: supplier_products supplier_products_variant_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.supplier_products
    ADD CONSTRAINT supplier_products_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES public.product_variants(variant_id) ON DELETE CASCADE;


--
-- Name: users users_auth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_auth_id_fkey FOREIGN KEY (auth_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: categories; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

--
-- Name: colors; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.colors ENABLE ROW LEVEL SECURITY;

--
-- Name: colors colors_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY colors_public_read ON public.colors FOR SELECT TO authenticated, anon USING (true);


--
-- Name: customer_addresses; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_addresses customer_addresses_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_addresses_read_own ON public.customer_addresses FOR SELECT TO authenticated USING ((customer_auth_id = ( SELECT auth.uid() AS uid)));


--
-- Name: customer_order_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_order_events ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_order_events customer_order_events_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_order_events_read_own ON public.customer_order_events FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.customer_orders o
  WHERE ((o.order_id = customer_order_events.order_id) AND (o.customer_auth_id = ( SELECT auth.uid() AS uid))))));


--
-- Name: customer_order_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_order_items customer_order_items_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_order_items_read_own ON public.customer_order_items FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.customer_orders o
  WHERE ((o.order_id = customer_order_items.order_id) AND (o.customer_auth_id = ( SELECT auth.uid() AS uid))))));


--
-- Name: customer_orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_orders customer_orders_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_orders_read_own ON public.customer_orders FOR SELECT TO authenticated USING ((customer_auth_id = ( SELECT auth.uid() AS uid)));


--
-- Name: customer_profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_profiles customer_profiles_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_profiles_read_own ON public.customer_profiles FOR SELECT TO authenticated USING ((auth_id = ( SELECT auth.uid() AS uid)));


--
-- Name: customer_return_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_return_items ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_return_items customer_return_items_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_return_items_read_own ON public.customer_return_items FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM (public.customer_return_requests r
     JOIN public.customer_orders o ON ((o.order_id = r.order_id)))
  WHERE ((r.return_id = customer_return_items.return_id) AND (o.customer_auth_id = ( SELECT auth.uid() AS uid))))));


--
-- Name: customer_return_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_return_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_return_requests customer_return_requests_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_return_requests_read_own ON public.customer_return_requests FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM public.customer_orders o
  WHERE ((o.order_id = customer_return_requests.order_id) AND (o.customer_auth_id = ( SELECT auth.uid() AS uid))))));


--
-- Name: customer_wishlists; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.customer_wishlists ENABLE ROW LEVEL SECURITY;

--
-- Name: customer_wishlists customer_wishlists_delete_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_wishlists_delete_own ON public.customer_wishlists FOR DELETE TO authenticated USING ((customer_auth_id = ( SELECT auth.uid() AS uid)));


--
-- Name: customer_wishlists customer_wishlists_insert_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_wishlists_insert_own ON public.customer_wishlists FOR INSERT TO authenticated WITH CHECK (((customer_auth_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM public.customer_profiles profile
  WHERE (profile.auth_id = ( SELECT auth.uid() AS uid))))));


--
-- Name: customer_wishlists customer_wishlists_read_own; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY customer_wishlists_read_own ON public.customer_wishlists FOR SELECT TO authenticated USING ((customer_auth_id = ( SELECT auth.uid() AS uid)));


--
-- Name: inventory; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;

--
-- Name: inventory_transactions; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;

--
-- Name: operations_notification_reads; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.operations_notification_reads ENABLE ROW LEVEL SECURITY;

--
-- Name: operations_notifications; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.operations_notifications ENABLE ROW LEVEL SECURITY;

--
-- Name: po_receipts; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.po_receipts ENABLE ROW LEVEL SECURITY;

--
-- Name: product_images; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

--
-- Name: product_images product_images_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY product_images_public_read ON public.product_images FOR SELECT TO authenticated, anon USING (true);


--
-- Name: product_size_equivalents; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_size_equivalents ENABLE ROW LEVEL SECURITY;

--
-- Name: product_size_equivalents product_size_equivalents_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY product_size_equivalents_public_read ON public.product_size_equivalents FOR SELECT TO authenticated, anon USING (true);


--
-- Name: product_sizes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_sizes ENABLE ROW LEVEL SECURITY;

--
-- Name: product_sizes product_sizes_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY product_sizes_public_read ON public.product_sizes FOR SELECT TO authenticated, anon USING (true);


--
-- Name: product_variants; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

--
-- Name: products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_order_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: purchase_orders; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: sale_items; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;

--
-- Name: sales; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;

--
-- Name: shipping_zone_provinces; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shipping_zone_provinces ENABLE ROW LEVEL SECURITY;

--
-- Name: shipping_zones; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.shipping_zones ENABLE ROW LEVEL SECURITY;

--
-- Name: sizes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sizes ENABLE ROW LEVEL SECURITY;

--
-- Name: sizes sizes_public_read; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sizes_public_read ON public.sizes FOR SELECT TO authenticated, anon USING (true);


--
-- Name: supplier_products; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.supplier_products ENABLE ROW LEVEL SECURITY;

--
-- Name: suppliers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

--
-- Name: users; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--

\unrestrict Th94ahUcUcDus5BY5Lhtj32uNJm0VhjHNpJf6eulJecZLHEyLlveuc1yfQjAU34

