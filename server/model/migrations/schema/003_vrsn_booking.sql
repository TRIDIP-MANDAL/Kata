-- Up Migration
CREATE TYPE booking_status AS ENUM ('confirmed', 'cancelled');

CREATE TABLE bookings (
    id BIGINT PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    event_id BIGINT NOT NULL REFERENCES events(id),
    num_tickets INTEGER NOT NULL,
    price_per_ticket DECIMAL(10, 2) NOT NULL,
    total_price DECIMAL(10, 2) NOT NULL,
    status booking_status NOT NULL DEFAULT 'confirmed',
    booked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    cancelled_at TIMESTAMP,

    CONSTRAINT chk_bookings_num_tickets CHECK (num_tickets >= 1),
    CONSTRAINT chk_bookings_price_per_ticket CHECK (price_per_ticket >= 0),
    CONSTRAINT chk_bookings_total_price CHECK (total_price = num_tickets * price_per_ticket),
    CONSTRAINT chk_bookings_cancelled_at CHECK (
        (status = 'confirmed' AND cancelled_at IS NULL) OR
        (status = 'cancelled' AND cancelled_at IS NOT NULL)
    )
);

-- Down Migration
DROP TABLE bookings;
DROP TYPE booking_status;