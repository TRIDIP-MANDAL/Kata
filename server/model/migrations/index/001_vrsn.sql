-- Up Migration
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE UNIQUE INDEX ux_users_email ON users (lower(email));
CREATE UNIQUE INDEX ux_events_code ON events (upper(event_code));
CREATE INDEX ix_events_starts_at ON events (starts_at);
CREATE INDEX ix_events_category_starts ON events (category, starts_at);
CREATE INDEX ix_events_price ON events (ticket_price);
CREATE INDEX ix_events_name_trgm  ON events USING gin (name  gin_trgm_ops);
CREATE INDEX ix_events_venue_trgm ON events USING gin (venue gin_trgm_ops);
-- Down Migration
DROP INDEX IF EXISTS ix_events_venue_trgm;
DROP INDEX IF EXISTS ix_events_name_trgm;
DROP INDEX IF EXISTS ix_events_price;
DROP INDEX IF EXISTS ix_events_category_starts;
DROP INDEX IF EXISTS ix_events_starts_at;
DROP INDEX IF EXISTS ux_events_code;
DROP INDEX IF EXISTS ux_users_email;