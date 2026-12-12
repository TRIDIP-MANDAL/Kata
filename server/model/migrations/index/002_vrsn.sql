-- Up Migration
CREATE INDEX ix_bookings_user_booked ON bookings (user_id, booked_at DESC);
CREATE INDEX ix_bookings_event ON bookings (event_id);
CREATE INDEX ix_bookings_event_confirmed ON bookings (event_id) WHERE status = 'confirmed';
-- Down Migration
DROP INDEX IF EXISTS ix_bookings_user_booked;
DROP INDEX IF EXISTS ix_bookings_event;
DROP INDEX IF EXISTS ix_bookings_event_confirmed;