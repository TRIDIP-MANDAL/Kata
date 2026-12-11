# Kata

A full-stack web application built with an Express + PostgreSQL backend and a React + Vite + Tailwind CSS frontend, following a TDD workflow with integration tests and documented AI prompt logs.

## Tech Stack

### Server (`server/`)
- **Runtime:** Node.js (ES Modules)
- **Framework:** Express 5
- **Database:** PostgreSQL (`pg`) with `node-pg-migrate`
- **Auth & Security:** `bcryptjs`, `jsonwebtoken`, `cors`
- **Testing:** Mocha, Chai, `esmock`
- **Logging & Config:** `morgan`, `dotenv`

### Client (`client/`)
- **Framework:** React 19
- **Build Tool:** Vite 8
- **Styling:** Tailwind CSS 4 (`@tailwindcss/vite`)
- **Linting:** ESLint 10

## Project Structure

```text
Kata/
├── client/                         # React + Vite frontend
│   ├── src/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── server/                         # Express + PostgreSQL backend
│   ├── controller/
│   │   └── auth.controller.js      # HTTP handlers for auth endpoints
│   ├── exception/
│   │   └── CustomError.js          # AppError, ValidationError, ConflictError, etc.
│   ├── model/
│   │   ├── dbInstance.js           # PostgreSQL connection pool
│   │   └── migrations/
│   │       ├── schema/             # Schema migrations (users table & user_role enum)
│   │       └── index/              # Index migrations
│   ├── repository/
│   │   └── auth.repository.js      # Database queries for users
│   ├── routes/
│   │   └── auth.route.js           # /api/auth router
│   ├── service/
│   │   └── auth.service.js         # Registration validation & business logic
│   ├── tests/
│   │   ├── integration/user/       # User integration tests (register, login)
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
SALT_ROUNDS=10
API_BASE_URL=http://localhost:5000
```

- `PORT`: Server port (defaults to `5000`).
- `DATABASE_URL`: PostgreSQL connection string used by `pg` and `node-pg-migrate`.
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

## Testing

Integration tests use Mocha and Chai against a running server and PostgreSQL database.

1. Ensure PostgreSQL is running and migrations have been applied.
2. Start the server (`node index.js` inside `server/`).
3. Run the integration tests from `server/`:

```bash
cd server
npx mocha tests/integration/user/register.test.js
```

Or using the test runner script:

```bash
cd server
sh ./tests/test_runner.sh
```
