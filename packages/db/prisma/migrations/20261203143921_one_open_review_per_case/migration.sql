-- A case may have at most one open review: queued, running, recommended or waiting for a person.
-- Before tightening the index, keep the newest open review per case and mark older ones SUPERSEDED,
-- with an append-only event explaining why. Nothing is deleted.
WITH ranked AS (
  SELECT id,
         row_number() OVER (PARTITION BY case_id ORDER BY created_at DESC) AS rn,
         first_value(id) OVER (PARTITION BY case_id ORDER BY created_at DESC) AS keep_id
  FROM reviews
  WHERE status IN ('QUEUED', 'RUNNING', 'RECOMMENDED', 'AWAITING_HUMAN')
),
superseded AS (
  UPDATE reviews r
  SET status = 'SUPERSEDED', finished_at = now()
  FROM ranked
  WHERE r.id = ranked.id AND ranked.rn > 1
  RETURNING r.id, ranked.keep_id
)
INSERT INTO review_events (review_id, seq, type, actor, payload)
SELECT s.id,
       (SELECT coalesce(max(e.seq), 0) + 1 FROM review_events e WHERE e.review_id = s.id),
       'review.superseded',
       'system:migration',
       jsonb_build_object('by', s.keep_id::text, 'reason', 'A newer review of this case is open; only one open review per case is allowed.')
FROM superseded s;

DROP INDEX IF EXISTS one_active_review;
CREATE UNIQUE INDEX one_open_review ON reviews(case_id)
  WHERE status IN ('QUEUED', 'RUNNING', 'RECOMMENDED', 'AWAITING_HUMAN');
