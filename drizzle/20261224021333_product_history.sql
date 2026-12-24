-- Edit history for products: who changed what, when, and what it said before.
--
-- Apply right after deploying the code that names the editor (setProductEditor
-- in src/lib/products.ts). Applied sooner, it would record CMS saves as a
-- script's. Until it is applied only the history screens fail to load; products
-- save as usual.
--
-- Most product edits don't go through the CMS. Copy and translation batches are
-- scripts that write straight to these tables, so triggers record the history:
-- they see every change, whatever made it.
-- - The CMS names the signed-in account on each save, so its changes carry that
--   person's name.
-- - Everything else is recorded as a script. A script can give a name with one
--   line anywhere inside its transaction:
--     select set_config('app.editor_name', 'Your name', true);
--
-- Each save adds one row per product as it commits, comparing the product
-- before and after. Saving without changing anything, or deleting and re-adding
-- the same photos, records nothing.
--
-- To undo, at any time (this removes the triggers and the recorded history):
--   DROP SCHEMA product_history CASCADE;

-- Its own schema, not `public`: the rows name staff, and Supabase's public Data
-- API only serves schemas it is told to.
CREATE SCHEMA product_history;

-- No foreign keys: the history outlives the products and accounts it names.
CREATE TABLE product_history.changes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id integer NOT NULL,
  -- The English name, so a deleted product can still be recognized.
  product_name text,
  action text NOT NULL CHECK (action IN ('created', 'updated', 'deleted')),
  source text NOT NULL CHECK (source IN ('cms', 'script')),
  -- The CMS account (users.id); null for a script.
  editor_id integer,
  -- The account's name when it saved, or the name a script gave, if any.
  editor_name text,
  -- What the database connection called itself, to help trace unnamed scripts.
  program text,
  -- [{ field, locale, before, after }], see ProductFieldChange in
  -- src/lib/product-history.ts.
  changes jsonb NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX changes_product_idx ON product_history.changes (product_id, id DESC);

-- How each part of a product looked before the running transaction touched it.
-- Emptied again as the transaction commits.
CREATE UNLOGGED TABLE product_history.pending (
  transaction_id xid8 NOT NULL,
  product_id integer NOT NULL,
  part text NOT NULL,
  locale text NOT NULL,
  before jsonb NOT NULL,
  PRIMARY KEY (transaction_id, product_id, part, locale)
);

-- The app connects as postgres, which bypasses row-level security.
ALTER TABLE product_history.changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_history.pending ENABLE ROW LEVEL SECURITY;

-- One part of a product as { field: value }, or {} when it doesn't exist. NULL
-- and empty text read the same, because the CMS form turns one into the other.
CREATE FUNCTION product_history.read_part(p_product_id integer, p_part text, p_locale text)
RETURNS jsonb
LANGUAGE sql STABLE
SET search_path = ''
AS $$
  SELECT coalesce(
    CASE p_part
      WHEN 'details' THEN (
        SELECT jsonb_build_object(
          'model_number', coalesce(p.model_number, ''),
          'category', coalesce(
            (SELECT c.name FROM public.category_translations c
              WHERE c.category_id = p.category_id AND c.locale = 'en' LIMIT 1),
            '#' || p.category_id,
            ''),
          'is_featured', p.is_featured,
          'is_active', p.is_active,
          'tags', coalesce(nullif(p.tags, ''), '[]'))
        FROM public.products p
        WHERE p.id = p_product_id)
      WHEN 'text' THEN (
        SELECT jsonb_build_object(
          'name', t.name,
          'slug', t.slug,
          'short_description', coalesce(t.short_description, ''),
          'full_description', coalesce(t.full_description, ''))
        FROM public.product_translations t
        WHERE t.product_id = p_product_id AND t.locale = p_locale)
      WHEN 'specs' THEN (
        SELECT jsonb_build_object('specs',
          coalesce(jsonb_agg(jsonb_build_array(s.spec_key, s.spec_value) ORDER BY s.id), '[]'))
        FROM public.product_specifications s
        WHERE s.product_id = p_product_id AND s.locale = p_locale)
      WHEN 'photos' THEN (
        SELECT jsonb_build_object('photos',
          coalesce(jsonb_agg(jsonb_build_object('url', i.image_url, 'main', i.is_primary)
            ORDER BY i.display_order, i.id), '[]'))
        FROM public.product_images i
        WHERE i.product_id = p_product_id)
    END,
    '{}');
$$;

-- Keeps the part as it is now, unless this transaction has already noted it.
CREATE FUNCTION product_history.note_part(p_product_id integer, p_part text, p_locale text)
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF p_product_id IS NULL OR EXISTS (
    SELECT 1 FROM product_history.pending
    WHERE transaction_id = pg_current_xact_id()
      AND product_id = p_product_id AND part = p_part AND locale = p_locale
  ) THEN
    RETURN;
  END IF;
  INSERT INTO product_history.pending (transaction_id, product_id, part, locale, before)
  VALUES (pg_current_xact_id(), p_product_id, p_part, p_locale,
    product_history.read_part(p_product_id, p_part, p_locale));
END;
$$;

-- Fires before every row change on the four product tables; the trigger's
-- argument says which part of the product the table holds. Both the old and the
-- new row count, since an update can move a row to another product or language.
CREATE FUNCTION product_history.note_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  BEGIN
    IF TG_ARGV[0] = 'details' THEN
      PERFORM product_history.note_part(coalesce(OLD.id, NEW.id), 'details', '');
    ELSIF TG_ARGV[0] = 'photos' THEN
      PERFORM product_history.note_part(OLD.product_id, 'photos', '');
      PERFORM product_history.note_part(NEW.product_id, 'photos', '');
    ELSE
      PERFORM product_history.note_part(OLD.product_id, TG_ARGV[0], OLD.locale);
      PERFORM product_history.note_part(NEW.product_id, TG_ARGV[0], NEW.locale);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- A gap in the history is better than a save that fails.
    RAISE WARNING 'product_history: change to % not recorded: %', TG_TABLE_NAME, SQLERRM;
  END;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

-- Fires at commit, once per noted part. The first call for a product takes all
-- of its parts and writes the history row; the others find nothing left to do.
CREATE FUNCTION product_history.record_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_new boolean;
  v_changes jsonb;
  v_editor_id integer;
  v_editor_name text;
BEGIN
  WITH noted AS (
    DELETE FROM product_history.pending
    WHERE transaction_id = NEW.transaction_id AND product_id = NEW.product_id
    RETURNING part, locale, before
  )
  SELECT
    bool_or(noted.part = 'details' AND noted.before = '{}'),
    jsonb_agg(
      jsonb_build_object(
        'field', diff.field,
        'locale', nullif(noted.locale, ''),
        'before', diff.before,
        'after', diff.after)
      ORDER BY noted.part, noted.locale, diff.field)
  INTO v_is_new, v_changes
  FROM noted
  CROSS JOIN LATERAL (
    SELECT field, old_values.value AS before, new_values.value AS after
    FROM jsonb_each(noted.before) AS old_values (field, value)
    FULL JOIN jsonb_each(product_history.read_part(NEW.product_id, noted.part, noted.locale))
      AS new_values (field, value) USING (field)
    WHERE old_values.value IS DISTINCT FROM new_values.value
  ) AS diff;

  IF v_changes IS NULL THEN
    RETURN NULL;
  END IF;

  -- After a transaction-local setting ends, Postgres reads it as '', not NULL.
  v_editor_id := nullif(current_setting('app.editor_id', true), '')::integer;
  IF v_editor_id IS NOT NULL THEN
    SELECT CASE WHEN lower(u.full_name) = lower(u.username) THEN u.full_name
      ELSE u.full_name || ' (' || u.username || ')' END
    INTO v_editor_name
    FROM public.users u WHERE u.id = v_editor_id;
  ELSE
    v_editor_name := nullif(btrim(current_setting('app.editor_name', true)), '');
  END IF;

  INSERT INTO product_history.changes
    (product_id, product_name, action, source, editor_id, editor_name, program, changes)
  VALUES (
    NEW.product_id,
    coalesce(
      (SELECT t.name FROM public.product_translations t
        WHERE t.product_id = NEW.product_id AND t.locale = 'en'),
      (SELECT c ->> 'before' FROM jsonb_array_elements(v_changes) c
        WHERE c ->> 'field' = 'name' AND c ->> 'locale' = 'en')),
    CASE
      WHEN NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = NEW.product_id) THEN 'deleted'
      WHEN v_is_new THEN 'created'
      ELSE 'updated'
    END,
    CASE WHEN v_editor_id IS NULL THEN 'script' ELSE 'cms' END,
    v_editor_id,
    v_editor_name,
    nullif(current_setting('application_name', true), ''),
    v_changes);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'product_history: change to product % not recorded: %', NEW.product_id, SQLERRM;
  RETURN NULL;
END;
$$;

CREATE TRIGGER product_history_note BEFORE INSERT OR UPDATE OR DELETE ON public.products
  FOR EACH ROW EXECUTE FUNCTION product_history.note_change('details');
CREATE TRIGGER product_history_note BEFORE INSERT OR UPDATE OR DELETE ON public.product_translations
  FOR EACH ROW EXECUTE FUNCTION product_history.note_change('text');
CREATE TRIGGER product_history_note BEFORE INSERT OR UPDATE OR DELETE ON public.product_specifications
  FOR EACH ROW EXECUTE FUNCTION product_history.note_change('specs');
CREATE TRIGGER product_history_note BEFORE INSERT OR UPDATE OR DELETE ON public.product_images
  FOR EACH ROW EXECUTE FUNCTION product_history.note_change('photos');

CREATE CONSTRAINT TRIGGER product_history_record AFTER INSERT ON product_history.pending
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION product_history.record_change();
