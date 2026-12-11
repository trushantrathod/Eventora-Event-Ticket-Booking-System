# Eventora - Event Ticket Booking System

Eventora is a full-stack event ticket booking platform developed
for the Incubyte Software Craftsperson Apprentice TDD Kata.

The application allows users to discover events, book tickets,
manage reservations and access their individual tickets. Administrators
can manage events and seat availability through a dedicated dashboard.

## Live Deployment

- Frontend: [Eventora](https://eventora-incubyte.vercel.app)
- Backend: [Eventora API](https://eventora-event-ticket-booking-system.onrender.com)
- 
The frontend is hosted on Vercel and the backend on Render.

The backend uses Render's free instance, which may experience
cold starts after inactivity. SQLite data is stored on
ephemeral storage and may reset when the service restarts.

## Demo Access

Explore the live application:

[**Launch Eventora**](https://eventora-incubyte.vercel.app/)

### Administrator Access

A dedicated administrator account is available for assessment
and demonstration purposes.

- Email: `admin@gmail.com`
- Password: 12345678

The administrator dashboard allows reviewers to:

- Create, update and delete events.
- Manage ticket prices and seat availability.
- View upcoming and past events.

### User Access

Regular users can create an account through the registration
page to explore events, book tickets, manage reservations
and interact with the booking assistant.

## Features

### User Features

- User registration and secure authentication
- Browse upcoming events
- Search events by name, venue and category
- Filter events by date and ticket price
- Real-time seat availability displayed from the backend
- Ticket booking and confirmation
- Unique booking references and individual ticket IDs
- Booking history and cancellation
- Account settings and password management
- Context-aware booking assistant
- Responsive interface with light and dark themes

### Administrator Features

- Dedicated admin dashboard
- Create, update and delete events
- Manage event information and pricing
- Add available seats to upcoming events
- View upcoming and past events
- Role-based access control

## Technology Stack

| Layer | Technologies |
|-------|-------------|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS, CSS |
| Icons | Lucide React |
| Backend | Node.js, Express, TypeScript |
| Database | SQLite, better-sqlite3 |
| Authentication | Firebase Authentication, JWT, bcrypt |
| Testing | Vitest, Supertest, Node.js Test Runner |
| Code Quality | ESLint, TypeScript |
| CI/CD | GitHub Actions |
| Version Control | Git, GitHub |

## Architecture

Eventora follows a modular, layered architecture that separates
the user interface, HTTP routing, business logic and database access.

Frontend (React + TypeScript)
          |
          | REST API / JWT
          |
Backend (Express + TypeScript)
          |
          | Middleware
          |
          | Route Handlers
          |
          | Service Layer
          |
          | Database Layer
          |
       SQLite

Firebase Authentication is accessed through the backend.
After authentication, the application issues its own JWT for
authorized API requests.

### Project Structure

    Eventora/
    ├── backend/
    │   ├── src/
    │   │   ├── db/
    │   │   ├── middleware/
    │   │   ├── modules/
    │   │   │   ├── auth/
    │   │   │   ├── bookings/
    │   │   │   ├── events/
    │   │   │   └── chat/
    │   │   ├── types/
    │   │   ├── app.ts
    │   │   └── server.ts
    │   ├── tests/
    │   └── .env.example
    ├── frontend/
    │   ├── public/
    │   ├── src/
    │   │   ├── api/
    │   │   ├── assets/
    │   │   ├── components/
    │   │   ├── context/
    │   │   ├── hooks/
    │   │   ├── pages/
    │   │   ├── utils/
    │   │   ├── App.tsx
    │   │   └── main.tsx
    │   └── .env.example
    ├── .github/workflows/
    ├── docs/
    ├── prompts/
    └── README.md

## Database Design

The application uses SQLite as its persistent relational database.

The primary database tables are:

- `users`: User accounts, authentication identities and roles.
- `events`: Event details, prices, dates and seat availability.
- `bookings`: Reservations, booking references, price snapshots
  and booking status.
- `booking_tickets`: Individual tickets associated with bookings.

Database relationships maintain consistency between users,
events, bookings and tickets.

Booking, cancellation and seat allocation operations are
performed within database transactions to maintain data
integrity and prevent inconsistent seat allocation.

## Business Rules

- Ticket quantities must be positive whole numbers.
- Users cannot book more tickets than the available seats.
- Tickets cannot be booked for past or started events.
- Administrators cannot add seats to past events.
- Only the booking owner can cancel their reservation.
- Bookings cannot be cancelled after the event has started.
- A booking cannot be cancelled twice.
- Successful cancellations restore the available seats.
- Booking prices are preserved at the time of purchase.
- Cancelled ticket records are retained for booking history.
- Administrative operations require administrator privileges.

## Getting Started

### Prerequisites

- Node.js 22 or a compatible newer version
- npm
- Git
- Firebase project (for Firebase authentication mode)

### 1. Clone the Repository

```bash
git clone https://github.com/trushantrathod/Eventora-Event-Ticket-Booking-System.git

cd Eventora-Event-Ticket-Booking-System
```

### 2. Backend Setup

```bash
cd backend
npm ci
```

Create a `.env` file using `.env.example`.

Generate a secure JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Environment Configuration

For development and assessment review, the application supports
local authentication without requiring a Firebase account.

```env
NODE_ENV=development
PORT=5000
JWT_SECRET=your_generated_secret
DATABASE_PATH=./data/eventora.db
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
AUTH_PROVIDER=local
ADMIN_EMAIL=
ADMIN_PASSWORD=
```

To create a local administrator, provide both `ADMIN_EMAIL`
and `ADMIN_PASSWORD`. Use a unique password of at least
12 characters and no more than 72 UTF-8 bytes.

Regular users can register through the application.

### Firebase Authentication

For Firebase authentication:

1. Create a Firebase project.
2. Enable Email/Password authentication.
3. Obtain the Firebase Web API key.
4. Create an administrator account in Firebase Authentication.
5. Copy the administrator account's UID.
6. Update the backend environment variables:

```env
AUTH_PROVIDER=firebase
FIREBASE_API_KEY=your_firebase_api_key
FIREBASE_ADMIN_UID=your_firebase_admin_uid
```

The Firebase administrator UID determines administrator access.

Local authentication is restricted to non-production environments.
Production deployment requires Firebase authentication.

Never commit actual credentials or JWT secrets.

### 4. Seed Sample Events

From the backend directory:

```bash
npm run seed:events
```

The seed script creates sample events for demonstration and
development purposes without requiring manual event creation.

The seed operation is designed to be repeatable without
duplicating the same sample events.

### 5. Start Backend

```bash
npm run dev
```

Backend URL:

    http://localhost:5000

Health check:

    http://localhost:5000/api/health

### 6. Frontend Setup

Open a separate terminal:

```bash
cd frontend
npm ci
npm run dev
```

Frontend URL:

    http://localhost:5173

The Vite development proxy forwards `/api` requests to
the local backend.

For a separately hosted backend, configure `VITE_API_URL`
using the backend's complete API base URL.

```env
VITE_API_URL=https://your-backend.example/api
```

## REST API Reference

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | /api/health | Public | API health check |
| POST | /api/auth/register | Public | Register user |
| POST | /api/auth/login | Public | Authenticate user |
| PATCH | /api/auth/me | User | Update profile |
| POST | /api/auth/change-password | User | Change password |
| GET | /api/events | User | List events |
| GET | /api/events/search | User | Search and filter events |
| POST | /api/events | Admin | Create event |
| PUT | /api/events/:id | Admin | Update event |
| DELETE | /api/events/:id | Admin | Delete event |
| POST | /api/events/:id/add-seats | Admin | Add available seats |
| POST | /api/events/:id/book | User | Book tickets |
| GET | /api/bookings/me | User | Retrieve own bookings |
| POST | /api/bookings/:id/cancel | User | Cancel booking |
| POST | /api/chat | User | Booking assistant |

Protected endpoints require the authorization header:

    Authorization: Bearer <JWT_TOKEN>

### Event Search Parameters

- `name`
- `venue`
- `category`
- `startDate`
- `endDate`
- `minPrice`
- `maxPrice`

## Security and Reliability

The application implements:

- JWT-based authentication
- Role-based authorization
- Password hashing for local authentication
- Firebase authentication for production
- Session expiration and token-version validation
- Request validation
- Parameterized SQL queries
- Authentication and chatbot rate limiting
- Configurable CORS allowlist
- Centralized error handling
- Transactional seat allocation
- Booking ownership validation
- Security response headers

## Booking Assistant

Eventora includes an integrated booking assistant that helps
authenticated users with event discovery, booking information
and common ticket-related questions.

The final implementation uses a local, rule-based assistant
rather than an external generative AI service.

The assistant is scoped to supported application operations
and the authenticated user's booking information.

No external LLM API key is required for this feature.

## Testing

Automated tests cover authentication, account management,
event management, booking, cancellation, ticket allocation,
Firebase integration, application hardening and event seeding.

### Backend Tests

```bash
cd backend

npm test
npm run test:integration
npm run test:coverage
```

### Individual Integration Suites

```bash
npm run test:hardening
npm run test:tickets
npm run test:firebase
npm run test:seed
```

### Frontend Verification

```bash
cd frontend

npm run lint
npm run build
```

Detailed test documentation is available in
[the test report](docs/test-report.md).

## Test-Driven Development

The project includes focused Red-Green-Refactor cycles
for improvements to the existing implementation.

### Cycle 1 — Registration Validation

- Red: Added tests for registration validation errors.
- Green: Corrected validation behavior.
- Refactor: Simplified validation using named constants.

### Cycle 2 — Event Search

- Red: Added tests for special characters in search queries.
- Green: Corrected literal character matching.
- Refactor: Simplified search normalization and validation.

### Cycle 3 — Booking Validation

- Red: Added a failing test for adding seats to a past event.
- Green: Implemented event date validation.
- Refactor: Centralized repeated event date validation.

These cycles demonstrate the use of automated regression
tests to improve the application's behavior and maintainability.

## Continuous Integration

GitHub Actions automatically checks the application
on pushes and pull requests.

The workflow performs:

- Dependency installation
- Backend TypeScript compilation
- Backend integration testing
- Automated test coverage generation
- Frontend ESLint validation
- Frontend production build

[View GitHub Actions](https://github.com/trushantrathod/Eventora-Event-Ticket-Booking-System/actions)

## Screenshots

### Landing Page

![Landing Page](docs/screenshots/landing.png)

### Login

![Login](docs/screenshots/login.png)

### Event Dashboard

![Event Dashboard](docs/screenshots/dashboard.png)

### Event Details

![Event Details](docs/screenshots/event-details.png)

### My Bookings

![My Bookings](docs/screenshots/my-bookings.png)

### Admin Dashboard

![Admin Dashboard](docs/screenshots/admin-dashboard.png)

### Booking Assistant

![Booking Assistant](docs/screenshots/booking-assistant.png)

## My AI Usage

### Tools Used

- OpenAI ChatGPT

### How AI Was Used

Throughout the development of Eventora, I used AI as a collaborative development assistant to accelerate learning, improve code quality and optimize implementation decisions.

I actively contributed to writing, modifying, debugging and testing the code. AI assisted in reviewing my implementations, identifying potential issues, suggesting corrections and generating code where needed. The suggestions were evaluated against the project requirements before integration.

AI assistance was particularly useful for:

- Reviewing and improving the modular backend architecture.
- Implementing and refining authentication and authorization.
- Optimizing database queries, transactions and seat allocation.
- Developing and improving frontend components.
- Identifying validation, security and concurrency edge cases.
- Designing regression and integration tests.
- Improving code readability and maintainability.
- Resolving TypeScript, dependency and ESLint issues.
- Preparing the CI workflow and project documentation.

### Reflection

My primary objective in using AI was to accelerate learning, improve development efficiency and optimize the application's implementation.

Rather than accepting generated solutions without verification, I reviewed the suggested code, evaluated its behavior and made corrections wherever necessary. AI also helped me explore alternative approaches and understand the reasoning behind important technical decisions.

During development, issues involving dependency compatibility, authentication responses, search behavior and frontend linting required further investigation and correction.

The Red-Green-Refactor cycles reinforced the importance of validating implementations through automated tests rather than relying solely on AI-generated solutions.

The final application successfully passed all 74 automated tests, along with frontend linting, production builds and GitHub Actions checks.

This experience strengthened my understanding of software craftsmanship, test-driven development, debugging, security and maintainable application architecture.

AI served as a collaborative tool for learning, implementation, code review and optimization, while testing, verification and engineering judgment remained essential throughout development.

### Transparency

AI conversation records are available in the [prompts directory](prompts/).

AI-assisted contributions are documented through Git commit co-author trailers and this disclosure.

## Author

**Trushant Rathod**

Computer Engineering Graduate

GitHub: https://github.com/trushantrathod

Developed for the Incubyte Software Craftsperson
Apprentice TDD Kata.
