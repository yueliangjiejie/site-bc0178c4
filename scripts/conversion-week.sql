-- Read-only, UTC, last seven days. Events are actions, not unique people.
-- Show anonymous totals only. Review the actual inbox separately for quality.
SELECT path, name, json_extract(props, '$.source') AS entry,
       COALESCE(json_extract(props,'$.release'),json_extract(props,'$.site_version_id'),'unknown') AS build,
       count(*) AS actions
FROM shipsite_events
WHERE occurred_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days')
  AND json_valid(props)
  AND json_extract(props,'$.environment') = 'production'
  AND COALESCE(json_extract(props,'$.probe'),0) NOT IN (1,'1','true')
  AND COALESCE(json_extract(props,'$.test_mode'),0) NOT IN (1,'1','true')
  AND name IN ('page_view','estimate_used','estimate_transfer','task_start','task_complete','builder_generate',
    'draft_edited','export','contact_link_added','geo_handoff','geo_audit','geo_fix_applied','geo_recheck',
    'consult_open','consult_start','consult_invalid','consult_submit','consult_error','consult_received')
GROUP BY path,name,entry,build ORDER BY actions DESC;

-- Confirmed storage in D1, not a click, email delivery or a qualified sale.
SELECT path,json_extract(payload,'$.service') AS service,json_extract(payload,'$.source') AS entry,count(*) AS stored
FROM shipsite_contact_messages
WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-7 days')
  AND id GLOB 'help_*' AND json_valid(payload)
GROUP BY path,service,entry;
