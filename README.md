# Kata

A full-stack web application built with an Express + PostgreSQL backend and a React + Vite + Tailwind CSS frontend, following a TDD workflow with integration tests and documented AI prompt logs.

## Tech Stack

### Server (`server/`)
- **Runtime:** Node.js (ES Modules)
- **Framework:** Express 5
- **Database:** PostgreSQL (`pg`) with `node-pg-migrate`
- **Auth & Security:** `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `cors`
- **Testing:** Mocha, Chai, `esmock`
- **Logging & Config:** `morgan`, `dotenv`

### Client (`client/`)
- **Framework:** React 19
- **Build Tool:** Vite 8
- **Styling:** Tailwind CSS 4 (`@tailwindcss/vite`)
- **Testing:** Vitest, React Testing Library, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom`
- **Linting:** ESLint 10

## Project Structure

```text
Kata/
├── client/                         # React + Vite frontend
│   ├── src/
│   │   ├── api/
│   │   │   ├── auth.api.js         # Auth API helpers (registerUser, loginUser, logoutUser)
│   │   │   ├── bookings.api.js     # Booking API helpers (createBooking, getMyBookings, cancelBooking)
│   │   │   └── events.api.js       # Events API helpers (getUpcomingEvents, searchEvents, createEvent, updateEvent, deleteEvent, addSeats)
│   │   ├── components/             # Shared UI components
│   │   │   ├── cards/
│   │   │   │   └── EventCard.jsx   # Reusable event card (details, sold-out/started state, Book button)
│   │   │   └── ui/
│   │   │       └── Button.jsx      # Reusable button with primary/secondary variants
│   │   ├── context/
│   │   │   └── AuthContext.jsx     # Cookie-based auth context (persists user in localStorage)
│   │   ├── features/
│   │   │   ├── admin/              # AdminEventsPage, AddEventModal (create/edit), DeleteEventModal, AddSeatsModal
│   │   │   ├── auth/               # LoginForm, LoginPage, RegisterForm, RegisterPage
│   │   │   ├── bookings/           # BookEventModal, MyBookingsPage (ticket booking modal & my bookings list/cancel)
│   │   │   └── events/             # EventsDashboard, EventFilters (upcoming events list, search & filters)
│   │   ├── routes/                 # Client route definitions
│   │   ├── App.jsx                 # Auth toggle (login/signup) & authenticated navigation (Events, My Bookings, Admin Events for admins)
│   │   ├── main.jsx
│   │   └── index.css
│   ├── tests/
│   │   ├── integration/
│   │   │   ├── admin/              # Admin integration tests (eventOptions, addEvent, updateEvent, deleteEvent, addSeats)
│   │   │   ├── auth/               # Auth integration tests (login, register, authContext)
│   │   │   ├── bookings/           # Booking integration tests (book, myBookings)
│   │   │   └── events/             # Events integration tests (dashbrdUpcmngEvens, searchFilterEvents)
│   │   └── reports/                # Saved frontend test run outputs
│   ├── test_runner.sh              # Vitest runner script
│   ├── eslint.config.js
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── server/                         # Express + PostgreSQL backend
│   ├── controller/
│   │   ├── auth.controller.js      # HTTP handlers for auth endpoints
│   │   ├── book.controller.js      # HTTP handlers for booking endpoints
│   │   └── event.controller.js     # HTTP handlers for event endpoints
│   ├── exception/
│   │   └── CustomError.js          # AppError, ValidationError, ConflictError, etc.
│   ├── middleware/
│   │   └── auth.middleware.js      # Session check, JWT authentication, and admin guard
│   ├── model/
│   │   ├── dbInstance.js           # PostgreSQL connection pool
│   │   └── migrations/
│   │       ├── schema/             # Schema migrations (users, events, bookings, enums)
│   │       └── index/              # Index migrations
│   ├── repository/
│   │   ├── auth.repository.js      # Database queries for users
│   │   ├── book.repository.js      # Transactional database queries for bookings
│   │   └── event.repository.js     # Database queries for events
│   ├── routes/
│   │   ├── auth.route.js           # /api/auth router
│   │   ├── book.route.js           # /api/events/:id/book and /api/bookings routers
│   │   └── event.route.js          # /api/events router
│   ├── service/
│   │   ├── auth.service.js         # Registration/login validation & business logic
│   │   ├── book.service.js         # Booking validation & business logic
│   │   └── event.service.js        # Event validation, creation, listing, search, update, delete & seat addition logic
│   ├── tests/
│   │   ├── integration/
│   │   │   ├── booking/            # Booking & seat addition integration tests (createBooking, eventSeatAddition, getMyBookings, cancelBooking)
│   │   │   ├── events/             # Event integration tests (eventCreation, getAllEvents, eventsSearchFilter, updateEvent, deleteEvent)
│   │   │   └── user/               # User integration tests (register, login)
│   │   ├── reports/                # Saved test run outputs
│   │   └── test_runner.sh          # Mocha test runner script
│   ├── index.js                    # Express app entry point
│   └── package.json
├── prompts/                        # AI prompt & workflow records
│   └── user/
└── README.md
```

## Getting Started

### Prerequisites
- Node.js (v18+ recommended)
- PostgreSQL database instance

### 1. Environment Configuration

Create a `.env` file inside `server/`:

```env
PORT=5000
DATABASE_URL=postgresql://<user>:<password>@<host>:<port>/<database>
JWT_SECRET=your-jwt-secret
COOKIE_KEY=token
SALT_ROUNDS=10
API_BASE_URL=http://localhost:5000
```

- `PORT`: Server port (defaults to `5000`).
- `DATABASE_URL`: PostgreSQL connection string used by `pg` and `node-pg-migrate`.
- `JWT_SECRET`: Secret key used to sign and verify JWT authentication tokens.
- `COOKIE_KEY`: Name of the signed `httpOnly` cookie storing the JWT session token.
- `SALT_ROUNDS`: Optional bcrypt salt rounds (defaults to `10`).
- `API_BASE_URL`: Base URL targeted by integration tests (defaults to `http://localhost:5000`).

### 2. Install Dependencies

```bash
# Install server dependencies
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

### 3. Database Migrations

Run schema and index migrations from `server/`:

```bash
cd server
npm run db:migrate
npm run db:indexes
```

To roll back migrations:

```bash
npm run db:rollback
npm run db:indexes:rollback
```

### 4. Run the Application

**Backend (`server/`):**

```bash
cd server
node index.js
```

**Frontend (`client/`):**

```bash
cd client
npm run dev
```

Other client scripts:
- `npm run build` — Build for production
- `npm run preview` — Preview the production build
- `npm run lint` — Run ESLint

## API Endpoints

### Health Check
- **GET** `/health`
  - **200 OK:** `{ "status": "ok" }`

### Authentication (`/api/auth`)
- **POST** `/api/auth/register`
  - **Request Body:**
    ```json
    {
      "name": "Jane Doe",
      "email": "jane@example.com",
      "password": "your-password",
      "role": "user"
    }
    ```
    - `name` (required, string, max 100 chars)
    - `email` (required, valid email, max 100 chars)
    - `password` (required, non-empty string)
    - `role` (optional, only `"user"` is permitted during registration)
  - **Responses:**
    - `201 Created`: `{ "success": true, "message": "User registered successfully." }`
    - `400 Bad Request`: Validation error (missing/invalid fields or unsupported role)
    - `409 Conflict`: `{ "success": false, "message": "User already exists, please login!" }`
    - `500 Internal Server Error`: Unexpected server error

- **POST** `/api/auth/login`
  - **Middleware:** `verifyExistingSession` (rejects with `400` if already logged in)
  - **Request Body:**
    ```json
    {
      "email": "jane@example.com",
      "password": "your-password"
    }
    ```
  - **Responses:**
    - `200 OK`: Sets signed `httpOnly` cookie (`COOKIE_KEY`) and returns:
      ```json
      {
        "success": true,
        "message": "User logged in successfully.",
        "user": {
          "id": "1",
          "name": "Jane Doe",
          "email": "jane@example.com",
          "role": "user"
        }
      }
      ```
    - `400 Bad Request`: Validation error or active session already exists
    - `401 Unauthorized`: Invalid password
    - `404 Not Found`: User not found
    - `500 Internal Server Error`: Unexpected server error

- **GET** `/api/auth/logout`
  - **Responses:**
    - `200 OK`: Clears `COOKIE_KEY` cookie and returns `{ "success": true, "message": "Logged out " }`
    - `500 Internal Server Error`: Unexpected server error

### Events (`/api/events`)
- **GET** `/api/events` *(Authenticated users)*
  - **Middleware:** `authenticate` (verifies JWT cookie, sets `req.user`)
  - **Query Parameters:**
    - `page` (optional, positive integer, defaults to `1`)
    - `limit` (optional, positive integer, defaults to `20`, max `100`)
  - **Behavior:**
    - Returns only upcoming events (`starts_at > CURRENT_TIMESTAMP`), including sold-out events (`seatsAvailable: 0`), sorted by `startsAt` ascending (soonest first).
    - Excludes internal/audit fields (`created_by`, `created_at`, `updated_at`).
  - **Responses:**
    - `200 OK`:
      ```json
      {
        "success": true,
        "message": "Events retrieved successfully.",
        "data": [
          {
            "id": "1",
            "eventCode": "EVT-2027-01",
            "name": "Summer Concert",
            "venue": "Main Auditorium",
            "category": "concert",
            "startsAt": "2027-06-15T18:00:00.000Z",
            "ticketPrice": 49.99,
            "seatsAvailable": 100
          }
        ]
      }
      ```
      Returns `data: []` when there are no upcoming events or when `page` is out of range.
    - `400 Bad Request`: Invalid `page` or `limit` query parameter
    - `401 Unauthorized`: Missing, expired, or invalid authentication cookie
    - `500 Internal Server Error`: Unexpected server error

- **GET** `/api/events/search` *(Authenticated users)*
  - **Middleware:** `authenticate` (verifies JWT cookie, sets `req.user`)
  - **Query Parameters:**
    - `name` (optional, partial case-insensitive match)
    - `venue` (optional, partial case-insensitive match)
    - `category` (optional, enum: `"concert"`, `"conference"`, `"sports"`, `"theatre"`, `"other"`)
    - `minPrice` / `maxPrice` (optional, non-negative numbers; inclusive bounds, `minPrice <= maxPrice`)
    - `startDate` / `endDate` (optional, valid date/ISO strings; `startDate <= endDate`, date-only `endDate` covers end of day)
    - `page` (optional, positive integer, defaults to `1`)
    - `limit` (optional, positive integer, defaults to `20`, max `100`)
  - **Responses:**
    - `200 OK`: `{ "success": true, "message": "Events retrieved successfully.", "data": [ ... ] }` (upcoming events matching all provided filters, sorted by `startsAt` ascending)
    - `400 Bad Request`: Invalid filter or pagination parameter
    - `401 Unauthorized`: Missing, expired, or invalid authentication cookie
    - `500 Internal Server Error`: Unexpected server error

- **POST** `/api/events` *(Admin only)*
  - **Middleware:** `authenticate` (verifies JWT cookie, sets `req.user`) → `requireAdmin` (enforces `role === 'admin'`)
  - **Request Body:**
    ```json
    {
      "event_code": "EVT-2027-01",
      "name": "Summer Concert",
      "description": "Live music event",
      "category": "concert",
      "venue": "Main Auditorium",
      "starts_at": "2027-06-15T18:00:00.000Z",
      "ends_at": "2027-06-15T21:00:00.000Z",
      "ticket_price": 49.99,
      "total_seats": 100,
      "seats_available": 100
    }
    ```
    - `event_code` (required, non-empty string, max 50 chars, unique)
    - `name` (required, non-empty string, max 200 chars)
    - `description` (optional, string or `null`)
    - `category` (optional, enum: `"concert"`, `"conference"`, `"sports"`, `"theatre"`, `"other"`; defaults to `"other"`)
    - `venue` (required, non-empty string, max 200 chars)
    - `starts_at` (required, valid ISO/date string)
    - `ends_at` (optional, valid ISO/date string strictly later than `starts_at`)
    - `ticket_price` (required, non-negative number within `DECIMAL(10, 2)` precision, i.e., `< 100000000`)
    - `total_seats` (required, whole number `>= 1` and `<= 2147483647`)
    - `seats_available` (required, whole number `>= 0` and `<= total_seats`)
  - **Responses:**
    - `201 Created`: `{ "success": true, "message": "Event created successfully.", "data": { ... } }`
    - `400 Bad Request`: Validation error (missing/invalid fields, invalid category, out-of-range seats/price, or `ends_at <= starts_at`)
    - `401 Unauthorized`: Missing or invalid authentication cookie
    - `403 Forbidden`: Authenticated user does not have the `admin` role
    - `409 Conflict`: Duplicate `event_code`
    - `500 Internal Server Error`: Unexpected server error

- **PUT** `/api/events/:id` *(Admin only)*
  - **Middleware:** `authenticate` (verifies JWT cookie, sets `req.user`) → `requireAdmin` (enforces `role === 'admin'`)
  - **Path Parameters:**
    - `id` (required, positive integer event ID)
  - **Request Body:** Any subset of updatable fields:
    - `event_code` (optional, non-empty string, max 50 chars, case-insensitive unique across other events)
    - `name` (optional, non-empty string, max 200 chars)
    - `description` (optional, string or `null`)
    - `category` (optional, enum: `"concert"`, `"conference"`, `"sports"`, `"theatre"`, `"other"`)
    - `venue` (optional, non-empty string, max 200 chars)
    - `starts_at` (optional, valid ISO/date string)
    - `ends_at` (optional, valid ISO/date string strictly later than `starts_at`, or `null`)
    - `ticket_price` (optional, non-negative number within `DECIMAL(10, 2)` precision, i.e., `< 100000000`)
    - `total_seats` (optional, whole number `>= 1` and `<= 2147483647`)
  - **Behavior:**
    - Ignores protected/extra fields (`seats_available`, `id`, `created_by`).
    - When `total_seats` changes, recalculates `seats_available` as `new_total_seats - booked_seats` (where `booked_seats = old_total_seats - old_seats_available`) and rejects reductions below `booked_seats`.
    - Allows resending the event's own `event_code` unchanged; rejects conflicts with other events case-insensitively.
    - Updates `updated_at` timestamp on modification.
  - **Responses:**
    - `200 OK`: `{ "success": true, "message": "Event updated successfully.", "data": { ... } }`
    - `400 Bad Request`: Non-numeric/invalid `id` or invalid field values
    - `401 Unauthorized`: Missing, expired, or invalid authentication cookie
    - `403 Forbidden`: Authenticated user does not have the `admin` role
    - `404 Not Found`: Event ID does not exist
    - `409 Conflict`: Duplicate `event_code` (case-insensitive) or `total_seats` reduced below booked seat count
    - `500 Internal Server Error`: Unexpected server error

- **DELETE** `/api/events/:id` *(Admin only)*
  - **Middleware:** `authenticate` (verifies JWT cookie, sets `req.user`) → `requireAdmin` (enforces `role === 'admin'`)
  - **Path Parameters:**
    - `id` (required, positive integer event ID)
  - **Behavior:**
    - Locks the target event row inside a database transaction (`SELECT ... FOR UPDATE`).
    - Rejects deletion with `409 Conflict` if the event has confirmed bookings (or triggers a foreign-key constraint violation).
    - Deletes only the specified event so it no longer appears in `GET /api/events` or `GET /api/events/search`.
  - **Responses:**
    - `200 OK`: `{ "success": true, "message": "Event deleted successfully." }`
    - `400 Bad Request`: Non-numeric, non-positive, or out-of-range `id`
    - `401 Unauthorized`: Missing, expired, or invalid authentication cookie
    - `403 Forbidden`: Authenticated user does not have the `admin` role
    - `404 Not Found`: Event ID does not exist
    - `409 Conflict`: `{ "success": false, "message": "Cannot delete event with confirmed bookings." }`
    - `500 Internal Server Error`: Unexpected server error

- **POST** `/api/events/:id/add-seats` *(Admin only)*
  - **Middleware:** `authenticate` (verifies JWT cookie, sets `req.user`) → `requireAdmin` (enforces `role === 'admin'`)
  - **Path Parameters:**
    - `id` (required, positive integer event ID)
  - **Request Body:**
    ```json
    {
      "seats": 50
    }
    ```
    - `seats` (required, whole number `>= 1` and `<= 2147483647`)
  - **Behavior:**
    - Atomically increments both `total_seats` and `seats_available` by `seats` in a single SQL `UPDATE` and updates `updated_at`.
    - Works for both partially booked and sold-out (`seats_available = 0`) events.
  - **Responses:**
    - `200 OK`: `{ "success": true, "message": "Seats added successfully.", "data": { ... } }` (returns the updated event row)
    - `400 Bad Request`: Invalid/non-numeric/non-positive `id`, missing/empty body, invalid `seats` (`0`, negative, decimal, string, `null`, or missing), or total seats exceeding the integer limit
    - `401 Unauthorized`: Missing, expired, or invalid authentication cookie
    - `403 Forbidden`: Authenticated user does not have the `admin` role
    - `404 Not Found`: Event ID does not exist
    - `500 Internal Server Error`: Unexpected server error

### Bookings (`/api/events/:id/book`, `/api/bookings`)
- **GET** `/api/bookings/me` *(Authenticated users & admins)*
  - **Middleware:** `authenticate` (verifies JWT cookie, sets `req.user`)
  - **Query Parameters:**
    - `limit` (optional, positive integer, defaults to `20`; values above `100` are clamped to `100`)
    - `cursor` (optional, opaque base64url JSON cursor `{ bookedAt, id }` returned as `pagination.nextCursor` from the previous page)
  - **Behavior:**
    - Returns only the authenticated user's own bookings, joined with `events` (`INNER JOIN events ON events.id = bookings.event_id`) to include `event_name`, `starts_at`, and `venue`.
    - Uses keyset (cursor) pagination ordered newest first (`bookings.booked_at DESC, bookings.id DESC`) for consistent, duplicate- and gap-free paging even when new bookings arrive mid-scroll or share identical timestamps.
    - Preserves microsecond precision by comparing `bookings.booked_at` against the cursor timestamp as `timestamp` (no timezone drift).
  - **Responses:**
    - `200 OK`:
      ```json
      {
        "success": true,
        "message": "Bookings fetched successfully.",
        "data": [
          {
            "id": "12",
            "user_id": "2",
            "event_id": "1",
            "num_tickets": 2,
            "price_per_ticket": "49.99",
            "total_price": "99.98",
            "status": "confirmed",
            "booked_at": "2026-12-12T08:00:00.000Z",
            "cancelled_at": null,
            "event_name": "Summer Concert",
            "starts_at": "2027-06-15T18:00:00.000Z",
            "venue": "Main Auditorium"
          }
        ],
        "pagination": {
          "hasMore": true,
          "nextCursor": "<base64url-cursor>"
        }
      }
      ```
      Returns `data: []` with `pagination: { hasMore: false, nextCursor: null }` when the user has no bookings. When on the final page, `hasMore` is `false` and `nextCursor` is `null`.
    - `400 Bad Request`: Invalid `limit` (`0`, negative, decimal, non-numeric, or empty) or invalid/malformed `cursor`
    - `401 Unauthorized`: Missing, expired, or invalid authentication cookie
    - `500 Internal Server Error`: Unexpected server error

- **POST** `/api/events/:id/book` *(Authenticated users & admins)*
  - **Middleware:** `authenticate` (verifies JWT cookie, sets `req.user`)
  - **Path Parameters:**
    - `id` (required, positive integer event ID)
  - **Request Body:**
    ```json
    {
      "tickets": 2
    }
    ```
    - `tickets` (required, whole number `>= 1` and `<= 2147483647`)
    - Extra fields (such as `userId`, `totalPrice`, `status`, `seats_available`) are ignored.
  - **Behavior:**
    - Executes inside a single PostgreSQL transaction with `SELECT ... FOR UPDATE` on the target event row so seat decrement and booking insert succeed or roll back atomically.
    - Rejects events that have already started or ended (`starts_at <= CURRENT_TIMESTAMP`), sold-out events (`seats_available = 0`), and requests exceeding `seats_available`.
    - Stores the authenticated user ID from the token, snapshots `price_per_ticket` from the event's current `ticket_price`, computes `total_price = num_tickets * price_per_ticket`, sets `booked_at` to `CURRENT_TIMESTAMP`, and defaults `status` to `"confirmed"` (`cancelled_at` is `null`).
    - Decrements `events.seats_available` by `tickets` and updates `events.updated_at`.
  - **Responses:**
    - `201 Created`:
      ```json
      {
        "success": true,
        "message": "Tickets booked successfully.",
        "data": {
          "id": "1",
          "user_id": "2",
          "event_id": "1",
          "num_tickets": 2,
          "price_per_ticket": "49.99",
          "total_price": "99.98",
          "status": "confirmed",
          "booked_at": "2026-12-12T08:00:00.000Z",
          "cancelled_at": null
        }
      }
      ```
    - `400 Bad Request`: Invalid/non-numeric/non-positive `id`, missing body, or invalid `tickets` (`0`, negative, decimal, string, `null`, array, or missing)
    - `401 Unauthorized`: Missing, expired, or invalid authentication cookie
    - `404 Not Found`: Event ID does not exist
    - `409 Conflict`: Event has already started/ended, event is sold out, or requested `tickets` exceed `seats_available`
    - `500 Internal Server Error`: Unexpected server error (transaction rolled back, seats unchanged)

- **POST** `/api/bookings/:id/cancel` *(Booking owner only — authenticated users & admins)*
  - **Middleware:** `authenticate` (verifies JWT cookie, sets `req.user`)
  - **Path Parameters:**
    - `id` (required, positive integer booking ID)
  - **Behavior:**
    - Only the user who created the booking may cancel it (even admins cannot cancel another user's booking).
    - Executes inside a single PostgreSQL transaction: locks the booking row (`SELECT ... FOR UPDATE`), checks existence, ownership, and status (`confirmed`), then locks the associated event row (`SELECT ... FOR UPDATE`) and verifies it has not started (`starts_at > CURRENT_TIMESTAMP`).
    - Sets `bookings.status` to `"cancelled"`, sets `bookings.cancelled_at` to `CURRENT_TIMESTAMP`, increments `events.seats_available` by `num_tickets`, and updates `events.updated_at` atomically.
    - Serializes concurrent cancel requests for the same booking so only one succeeds and seats are never returned twice.
  - **Responses:**
    - `200 OK`:
      ```json
      {
        "success": true,
        "message": "Booking cancelled successfully.",
        "data": {
          "id": "1",
          "user_id": "2",
          "event_id": "1",
          "num_tickets": 2,
          "price_per_ticket": "49.99",
          "total_price": "99.98",
          "status": "cancelled",
          "booked_at": "2026-12-12T08:00:00.000Z",
          "cancelled_at": "2026-12-12T10:15:00.000Z"
        }
      }
      ```
    - `400 Bad Request`: Invalid/non-numeric/non-positive `id`
    - `401 Unauthorized`: Missing, expired, or invalid authentication cookie
    - `403 Forbidden`: Authenticated user does not own the booking
    - `404 Not Found`: Booking ID (or associated event) does not exist
    - `409 Conflict`: Booking is already cancelled or the event has already started/ended
    - `500 Internal Server Error`: Unexpected server error (transaction rolled back, booking and seats unchanged)

## Testing

### Server Integration Tests

Integration tests use Mocha and Chai against a running server and PostgreSQL database.

1. Ensure PostgreSQL is running and migrations have been applied.
2. Start the server (`node index.js` inside `server/`).
3. Run the integration tests from `server/`:

```bash
cd server
npx mocha tests/integration/user/register.test.js
npx mocha tests/integration/user/login.test.js
npx mocha tests/integration/events/eventCreation.test.js
npx mocha tests/integration/events/getAllEvents.test.js
npx mocha tests/integration/events/eventsSearchFilter.test.js
npx mocha tests/integration/events/updateEvent.test.js
npx mocha tests/integration/events/deleteEvent.test.js
npx mocha tests/integration/booking/createBooking.test.js
npx mocha tests/integration/booking/eventSeatAddition.test.js
npx mocha tests/integration/booking/getMyBookings.test.js
npx mocha tests/integration/booking/cancelBooking.test.js
```

Or using the test runner script:

```bash
cd server
sh ./tests/test_runner.sh
```

### Client Integration Tests

Frontend tests use Vitest and React Testing Library with `jsdom` (API calls are mocked).

```bash
cd client
npx vitest run tests/integration/auth/login.test.js
npx vitest run tests/integration/auth/register.test.js
npx vitest run tests/integration/auth/authContext.test.js
npx vitest run tests/integration/events/dashbrdUpcmngEvens.test.js
npx vitest run tests/integration/events/searchFilterEvents.test.js
npx vitest run tests/integration/bookings/book.test.js
npx vitest run tests/integration/bookings/myBookings.test.js
npx vitest run tests/integration/admin/eventOptions.test.js
npx vitest run tests/integration/admin/addEvent.test.js
npx vitest run tests/integration/admin/updateEvent.test.js
npx vitest run tests/integration/admin/deleteEvent.test.js
npx vitest run tests/integration/admin/addSeats.test.js
```

Or run a feature folder together:

```bash
cd client
npx vitest run tests/integration/admin/
npx vitest run tests/integration/auth/
npx vitest run tests/integration/events/
npx vitest run tests/integration/bookings/
```

Or using the test runner script:

```bash
cd client
sh ./test_runner.sh
```
