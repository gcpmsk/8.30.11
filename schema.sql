-- =====================================================================
-- SATYAM GOLD — PostgreSQL schema
-- इसे Adminer के "SQL command" box में paste करके Execute कर दें
-- (DB: postgres, Schema: public)
-- =====================================================================

CREATE TABLE IF NOT EXISTS sg_store (
    key        TEXT PRIMARY KEY,
    value      JSONB       NOT NULL,
    updated_at BIGINT      NOT NULL DEFAULT (EXTRACT(EPOCH FROM now()) * 1000)::BIGINT,
    synced_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sg_store_updated_at_idx ON sg_store (updated_at);
CREATE INDEX IF NOT EXISTS sg_store_synced_at_idx  ON sg_store (synced_at);

-- हर बार row बदलने पर synced_at अपने आप update
CREATE OR REPLACE FUNCTION sg_touch_synced_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.synced_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS sg_store_touch ON sg_store;
CREATE TRIGGER sg_store_touch
    BEFORE UPDATE ON sg_store
    FOR EACH ROW EXECUTE FUNCTION sg_touch_synced_at();

-- =====================================================================
-- (Optional) देखने के लिए — कौन सी key कब save हुई
--   SELECT key, updated_at, synced_at FROM sg_store ORDER BY synced_at DESC;
-- Notebook का पूरा data:
--   SELECT value FROM sg_store WHERE key = 'sg_nb_16-08-2026';
-- =====================================================================

-- =====================================================================
-- (Optional, नया) Wheat slips — Cash Discount के साथ देखने के लिए VIEW
-- कोई नयी table / column ज़रूरी नहीं: Cash Discount (cashDiscAmt, cashDiscPct,
-- cashDisc) wheat slip के JSON में अपने आप save होता है (sg_wrcpt_<date> key).
-- Rate Set भी notebook JSON (sg_nb_<date>) में ही बदलता है.
-- =====================================================================
CREATE OR REPLACE VIEW sg_wheat_slips AS
SELECT
    s.key                                   AS store_key,
    substr(s.key, length('sg_wrcpt_') + 1)  AS slip_date,
    e->>'no'                                AS slip_no,
    COALESCE(NULLIF(e->>'nameHi',''), e->>'name') AS farmer,
    e->>'address'                           AS address,
    NULLIF(e->>'rate','')::numeric          AS rate,
    NULLIF(e->>'grossAmt','')::numeric      AS gross_amount,
    NULLIF(e->>'bagCut','')::numeric        AS bag_cut,
    COALESCE(NULLIF(e->>'cashDiscAmt','')::numeric, 0) AS cash_discount_amt,
    COALESCE(NULLIF(e->>'cashDiscPct','')::numeric, 0) AS cash_discount_pct,
    COALESCE(NULLIF(e->>'cashDisc','')::numeric, 0)    AS cash_discount_total,
    NULLIF(e->>'finalPay','')::numeric      AS final_payable
FROM sg_store s,
     LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.value)='array' THEN s.value ELSE '[]'::jsonb END) AS e
WHERE s.key LIKE 'sg_wrcpt_%';
-- देखने के लिए:  SELECT * FROM sg_wheat_slips ORDER BY slip_date DESC;

-- =====================================================================
-- (Optional, नया) Tally View — PDF Upload D/C से आई parties name-by-name देखने के लिए
-- कोई नयी table नहीं चाहिए: हर party अपनी key  sg_tvup_<cred|deb>_<NAME>_<time>  में save होती है.
-- Upload Preview में Due / Paid "band" करने पर वह amount 0 save होता है (सिर्फ़ नाम+पता).
-- देखने के लिए:  SELECT * FROM sg_tally_uploads ORDER BY uploaded_on DESC, name;
-- Creditors में सिर्फ़:  SELECT * FROM sg_tally_uploads WHERE kind='cred';
-- =====================================================================
CREATE OR REPLACE VIEW sg_tally_uploads AS
SELECT
    key                                         AS store_key,
    CASE value->>'kind' WHEN 'deb' THEN 'deb' ELSE 'cred' END AS kind,
    value->>'name'                              AS name,
    value->>'address'                           AS address,
    COALESCE(NULLIF(value->>'due','')::numeric, 0)  AS due,
    COALESCE(NULLIF(value->>'paid','')::numeric, 0) AS paid,
    value->>'note'                              AS note,
    value->>'date'                              AS uploaded_on,
    value->>'ts'                                AS uploaded_at
FROM sg_store
WHERE key LIKE 'sg_tvup\_%' AND jsonb_typeof(value) = 'object';
