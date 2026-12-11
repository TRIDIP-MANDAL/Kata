-- Up Migration
CREATE TYPE event_category AS ENUM ('concert', 'conference', 'sports', 'theatre', 'other');

CREATE TABLE events (
    id BIGINT PRIMARY KEY,
    event_code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    category event_category NOT NULL DEFAULT 'other',
    venue VARCHAR(200) NOT NULL,
    starts_at TIMESTAMP NOT NULL,
    ends_at TIMESTAMP,
    ticket_price DECIMAL(10, 2) NOT NULL,
    total_seats INTEGER NOT NULL,
    seats_available INTEGER NOT NULL,
    created_by BIGINT NOT NULL REFERENCES users(id),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_events_ticket_price CHECK (ticket_price >= 0),
    CONSTRAINT chk_events_total_seats CHECK (total_seats > 0),
    CONSTRAINT chk_events_seats_available CHECK (seats_available >= 0 AND seats_available <= total_seats),
    CONSTRAINT chk_events_time_range CHECK (ends_at IS NULL OR ends_at > starts_at)
);

-- Down Migration
DROP TABLE events;
DROP TYPE event_category;