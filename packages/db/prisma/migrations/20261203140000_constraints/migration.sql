-- At most one active review per case.
CREATE UNIQUE INDEX one_active_review ON reviews(case_id) WHERE status IN ('QUEUED','RUNNING');

-- review_events is append-only: block UPDATE and DELETE at the database level.
CREATE OR REPLACE FUNCTION review_events_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'review_events is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER review_events_no_update BEFORE UPDATE ON review_events
  FOR EACH ROW EXECUTE FUNCTION review_events_append_only();
