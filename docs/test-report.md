# Eventora — Test Report

## 1. Objective

The objective of testing is to verify the correctness,
reliability and security of the Eventora Event Ticket
Booking System.

Testing focuses on business rules, authentication,
authorization, API behavior, database consistency and
frontend build quality.

## 2. Testing Tools

| Tool | Purpose |
|------|---------|
| Vitest | Automated backend testing |
| Supertest | HTTP API testing |
| Node.js Test Runner | Integration testing |
| V8 Coverage | Backend code coverage |
| ESLint | Frontend static analysis |
| TypeScript | Type checking |
| GitHub Actions | Continuous integration |

## 3. Automated Test Suites

| Test File | Coverage Area |
|-----------|---------------|
| auth.test.ts | Registration and authentication |
| account.test.ts | Profile and password management |
| events.test.ts | Event management and search |
| bookings.test.ts | Booking, cancellation and seat management |
| chat.test.ts | Booking assistant |
| hardening.integration.cjs | Security and reliability |
| tickets.integration.cjs | Individual ticket allocation |
| firebase.integration.cjs | Firebase authentication integration |
| seed-events.integration.cjs | Sample event seeding |

## 4. Critical Test Scenarios

### Authentication and Authorization

- Valid user registration
- Invalid registration data
- Duplicate account handling
- Successful and unsuccessful login
- Protected endpoint access
- Administrator authorization
- Account updates and password management

### Event Management

- Event creation
- Event modification
- Event deletion
- Upcoming event listing
- Event search and filtering
- Literal special-character matching
- Invalid event data
- Restricted administrator operations

### Booking Management

- Successful ticket booking
- Seat availability reduction
- Booking price calculation
- Invalid ticket quantities
- Insufficient seat availability
- Booking for past events
- Booking for nonexistent events
- Retrieval of user-specific bookings

### Cancellation

- Successful booking cancellation
- Restoration of available seats
- Unauthorized cancellation
- Duplicate cancellation
- Cancellation after an event starts

### Ticket Allocation

- Unique booking references
- Individual ticket identifiers
- Ticket allocation consistency
- Preservation of cancelled ticket records

### Security and Reliability

- Request validation
- Access control
- Session validation
- CORS restrictions
- Rate limiting
- Transactional database operations

## 5. TDD Regression Cycles

### Registration Validation

A focused regression cycle was used to improve
registration validation and error handling.

### Event Search

A regression test was introduced to identify incorrect
matching of special characters in event search.

The implementation was corrected and subsequently
refactored.

### Booking Date Validation

A regression test was introduced for attempts to
add seats to a past event.

Observed RED stage:

- Total tests: 11
- Passed: 10
- Failed: 1
- Expected HTTP status: 400
- Actual HTTP status: 200

The implementation was updated to reject the invalid
operation. Repeated event date validation was then
centralized into a shared helper method.

## 6. Continuous Integration Results

Environment: Ubuntu, Node.js 22

| Verification | Result |
|--------------|--------|
| Backend dependency installation | Passed |
| Backend TypeScript build | Passed |
| Backend integration tests | Passed |
| Backend coverage test execution | Passed |
| Frontend dependency installation | Passed |
| Frontend ESLint | Passed |
| Frontend production build | Passed |

Verified CI commit:

    6c3e602f21fedf63d94896810500b9bc7d69c5a0

GitHub Actions evidence:

https://github.com/trushantrathod/Eventora-Event-Ticket-Booking-System/actions/runs/48798187932

## 7. Detailed Test Metrics

| Metric | Result |
|--------|--------|
| Automated backend tests passed | Pending final count |
| Integration tests passed | Pending final count |
| Statement coverage | Pending measurement |
| Branch coverage | Pending measurement |
| Function coverage | Pending measurement |
| Line coverage | Pending measurement |

Exact metrics will be recorded from the final test
execution output.

## 8. Manual Verification

| Scenario | Result |
|----------|--------|
| User registration and login | Not recorded |
| Event discovery and filtering | Not recorded |
| Successful ticket booking | Not recorded |
| Booking history and cancellation | Not recorded |
| Administrator event management | Not recorded |
| Booking assistant | Not recorded |
| Responsive interface | Not recorded |
| Light and dark themes | Not recorded |

## 9. Reproducing the Tests

Backend:

```bash
cd backend

npm ci
npm run build
npm test
npm run test:integration
npm run test:coverage
```

Frontend:

```bash
cd frontend

npm ci
npm run lint
npm run build
```

## 10. Conclusion

The verified GitHub Actions workflow successfully completed
the automated backend and frontend checks.

Automated testing provides coverage of the application's
core business rules, authentication, authorization and
booking consistency.

The test results represent the tested scenarios and do not
constitute a guarantee that the application is free of defects.