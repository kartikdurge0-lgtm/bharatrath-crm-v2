
-- Bharatrath CRM: Accounting Invoice GST breakup and automation
-- Additive migration. Existing invoices, payments and numbering are preserved.

BEGIN;

-- 1. Add GST breakup columns safely.
ALTER TABLE public.accounting_invoices
  ADD COLUMN IF NOT EXISTS cgst_amount numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_amount numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst_amount numeric(12,2) NOT NULL DEFAULT 0;


-- 2. Backfill GST breakup for invoices already created.
UPDATE public.accounting_invoices
SET
  cgst_amount = CASE
    WHEN LOWER(BTRIM(COALESCE(client_state, ''))) = 'maharashtra'
    THEN ROUND(gst_amount / 2, 2)
    ELSE 0
  END,
  sgst_amount = CASE
    WHEN LOWER(BTRIM(COALESCE(client_state, ''))) = 'maharashtra'
    THEN gst_amount - ROUND(gst_amount / 2, 2)
    ELSE 0
  END,
  igst_amount = CASE
    WHEN LOWER(BTRIM(COALESCE(client_state, ''))) <> 'maharashtra'
         AND NULLIF(BTRIM(COALESCE(client_state, '')), '') IS NOT NULL
    THEN gst_amount
    ELSE 0
  END;


-- 3. Helper: generate one invoice for an eligible payment.
CREATE OR REPLACE FUNCTION public.generate_accounting_invoice_for_payment_id(
  p_payment_id bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_payment public.payments%ROWTYPE;

  v_financial_year text;
  v_fy_start integer;
  v_sequence integer;
  v_invoice_number text;

  v_taxable_amount numeric(12,2);
  v_gst_amount numeric(12,2);
  v_cgst_amount numeric(12,2);
  v_sgst_amount numeric(12,2);
  v_igst_amount numeric(12,2);

  v_client_name text;
  v_contact_person text;
  v_phone text;
  v_email text;
  v_address text;
  v_city text;
  v_state text;
  v_pincode text;
  v_gstin text;
  v_original_invoice_number text;

BEGIN
  -- Serialize processing for the same payment.
  PERFORM pg_advisory_xact_lock(p_payment_id);

  -- Lock and fetch payment.
  SELECT *
  INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;

  -- Only Received payments are eligible.
  IF NOT FOUND OR v_payment.status <> 'Received' THEN
    RETURN;
  END IF;

  -- Prevent duplicate invoices.
  IF EXISTS (
    SELECT 1
    FROM public.accounting_invoices
    WHERE payment_id = p_payment_id
  ) THEN
    RETURN;
  END IF;

  -- Fetch client and original invoice details.
  SELECT
    c.company_name,
    c.contact_person,
    c.phone,
    c.email,
    c.address,
    c.city,
    c.state,
    c.pincode,
    c.gst_number,
    i.invoice_number
  INTO
    v_client_name,
    v_contact_person,
    v_phone,
    v_email,
    v_address,
    v_city,
    v_state,
    v_pincode,
    v_gstin,
    v_original_invoice_number
  FROM public.clients c
  JOIN public.invoices i
    ON i.id = v_payment.invoice_id
   AND i.client_id = v_payment.client_id
  WHERE c.id = v_payment.client_id;

  -- Missing address or invalid payment: skip invoice generation.
  IF NOT FOUND
     OR NULLIF(BTRIM(v_state), '') IS NULL
     OR NULLIF(BTRIM(v_pincode), '') IS NULL
     OR v_payment.amount IS NULL
     OR v_payment.amount <= 0
     OR v_payment.payment_date IS NULL
  THEN
    RETURN;
  END IF;

  -- GST-inclusive calculation at 18%.
  v_taxable_amount := ROUND(v_payment.amount / 1.18, 2);
  v_gst_amount := v_payment.amount - v_taxable_amount;

  -- Initialize GST breakup.
  v_cgst_amount := 0;
  v_sgst_amount := 0;
  v_igst_amount := 0;

  -- Existing rule: Maharashtra = CGST + SGST; other states = IGST.
  IF LOWER(BTRIM(v_state)) = 'maharashtra' THEN
    v_cgst_amount := ROUND(v_gst_amount / 2, 2);
    v_sgst_amount := v_gst_amount - v_cgst_amount;
  ELSE
    v_igst_amount := v_gst_amount;
  END IF;

  -- Indian financial year: April to March.
  v_fy_start :=
    EXTRACT(YEAR FROM v_payment.payment_date)::integer
    - CASE
        WHEN EXTRACT(MONTH FROM v_payment.payment_date) < 4 THEN 1
        ELSE 0
      END;

  v_financial_year :=
    v_fy_start::text || '-' ||
    RIGHT((v_fy_start + 1)::text, 2);

  -- Allocate invoice number atomically.
  INSERT INTO public.accounting_invoice_sequences (
    financial_year,
    last_number
  )
  VALUES (v_financial_year, 1)
  ON CONFLICT (financial_year)
  DO UPDATE SET
    last_number =
      public.accounting_invoice_sequences.last_number + 1
  RETURNING last_number INTO v_sequence;

  v_invoice_number :=
    'BRAC-' || v_financial_year || '/' ||
    LPAD(v_sequence::text, 4, '0');

  -- Create accounting invoice.
  INSERT INTO public.accounting_invoices (
    invoice_number,
    financial_year,
    payment_id,
    invoice_id,
    client_id,
    invoice_date,
    payment_amount,
    taxable_amount,
    gst_rate,
    gst_amount,
    cgst_amount,
    sgst_amount,
    igst_amount,
    total_amount,
    client_name,
    client_contact_person,
    client_phone,
    client_email,
    client_address,
    client_city,
    client_state,
    client_pincode,
    client_gstin,
    payment_method,
    transaction_reference,
    payment_notes,
    original_invoice_number
  )
  VALUES (
    v_invoice_number,
    v_financial_year,
    v_payment.id,
    v_payment.invoice_id,
    v_payment.client_id,
    v_payment.payment_date,
    v_payment.amount,
    v_taxable_amount,
    18.00,
    v_gst_amount,
    v_cgst_amount,
    v_sgst_amount,
    v_igst_amount,
    v_payment.amount,
    v_client_name,
    v_contact_person,
    v_phone,
    v_email,
    v_address,
    v_city,
    v_state,
    v_pincode,
    v_gstin,
    v_payment.payment_method,
    v_payment.transaction_reference,
    v_payment.notes,
    v_original_invoice_number
  )
  ON CONFLICT (payment_id) DO NOTHING;

END;
$$;

ALTER FUNCTION public.generate_accounting_invoice_for_payment_id(bigint)
  OWNER TO postgres;

-- Restrict direct execution of the SECURITY DEFINER helper.
REVOKE EXECUTE
ON FUNCTION public.generate_accounting_invoice_for_payment_id(bigint)
FROM PUBLIC, anon, authenticated;


-- 4. Payment trigger: retain cancellation behaviour and generate invoices.
CREATE OR REPLACE FUNCTION public.create_accounting_invoice_for_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  -- Cancel linked accounting invoice when payment is cancelled.
  IF NEW.status = 'Cancelled' THEN
    UPDATE public.accounting_invoices
    SET
      status = 'Cancelled',
      cancelled_at = COALESCE(cancelled_at, now()),
      updated_at = now()
    WHERE payment_id = NEW.id
      AND status <> 'Cancelled';

    RETURN NEW;
  END IF;

  -- Generate invoice for Received payment.
  IF NEW.status = 'Received' THEN
    PERFORM public.generate_accounting_invoice_for_payment_id(NEW.id);
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.create_accounting_invoice_for_payment()
  OWNER TO postgres;

-- Restrict direct execution of trigger function.
REVOKE EXECUTE
ON FUNCTION public.create_accounting_invoice_for_payment()
FROM PUBLIC, anon, authenticated;


-- 5. Retry pending Received payments when client address is completed.
CREATE OR REPLACE FUNCTION public.retry_accounting_invoices_after_client_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_payment_id bigint;

BEGIN
  -- Do not retry until state and pincode are available.
  IF NULLIF(BTRIM(NEW.state), '') IS NULL
     OR NULLIF(BTRIM(NEW.pincode), '') IS NULL
  THEN
    RETURN NEW;
  END IF;

  -- Find pending Received payments for this client.
  FOR v_payment_id IN
    SELECT p.id
    FROM public.payments p
    WHERE p.client_id = NEW.id
      AND p.status = 'Received'
    ORDER BY p.payment_date, p.id
  LOOP
    PERFORM public.generate_accounting_invoice_for_payment_id(v_payment_id);
  END LOOP;

  RETURN NEW;
END;
$$;

ALTER FUNCTION public.retry_accounting_invoices_after_client_update()
  OWNER TO postgres;

-- Restrict direct execution of trigger function.
REVOKE EXECUTE
ON FUNCTION public.retry_accounting_invoices_after_client_update()
FROM PUBLIC, anon, authenticated;


-- Attach client address update trigger.
DROP TRIGGER IF EXISTS trg_retry_accounting_invoices_after_client_update
  ON public.clients;

CREATE TRIGGER trg_retry_accounting_invoices_after_client_update
AFTER UPDATE OF state, pincode ON public.clients
FOR EACH ROW
WHEN (
  OLD.state IS DISTINCT FROM NEW.state
  OR OLD.pincode IS DISTINCT FROM NEW.pincode
)
EXECUTE FUNCTION public.retry_accounting_invoices_after_client_update();


-- 6. Reattach payment triggers to the updated function.
DROP TRIGGER IF EXISTS trg_accounting_invoice_payment_insert
  ON public.payments;

CREATE TRIGGER trg_accounting_invoice_payment_insert
AFTER INSERT ON public.payments
FOR EACH ROW
EXECUTE FUNCTION public.create_accounting_invoice_for_payment();


DROP TRIGGER IF EXISTS trg_accounting_invoice_payment_status
  ON public.payments;

CREATE TRIGGER trg_accounting_invoice_payment_status
AFTER UPDATE OF status ON public.payments
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.create_accounting_invoice_for_payment();


-- 7. Synchronize invoice sequences before backfill.
INSERT INTO public.accounting_invoice_sequences (
  financial_year,
  last_number
)
SELECT
  financial_year,
  MAX((regexp_match(invoice_number, '/([0-9]+)$'))[1]::integer)
FROM public.accounting_invoices
WHERE invoice_number ~ '^BRAC-[0-9]{4}-[0-9]{2}/[0-9]+$'
GROUP BY financial_year
ON CONFLICT (financial_year)
DO UPDATE SET
  last_number = GREATEST(
    public.accounting_invoice_sequences.last_number,
    EXCLUDED.last_number
  );


-- 8. Backfill eligible historical Received payments.
DO $$
DECLARE
  v_payment_id bigint;

BEGIN
  FOR v_payment_id IN
    SELECT p.id
    FROM public.payments p
    JOIN public.invoices i
      ON i.id = p.invoice_id
     AND i.client_id = p.client_id
    JOIN public.clients c
      ON c.id = p.client_id
    WHERE p.status = 'Received'
      AND p.amount > 0
      AND p.payment_date IS NOT NULL
      AND NULLIF(BTRIM(c.state), '') IS NOT NULL
      AND NULLIF(BTRIM(c.pincode), '') IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM public.accounting_invoices ai
        WHERE ai.payment_id = p.id
      )
    ORDER BY p.payment_date, p.id
  LOOP
    PERFORM public.generate_accounting_invoice_for_payment_id(v_payment_id);
  END LOOP;
END;
$$;

COMMIT;
