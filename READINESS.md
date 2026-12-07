# Club Events Readiness Report

## Live URL & Deployment
- **Production URL:** Pending (`course.json` placeholder / local environment)
- **Production Deployment:** Pending.
- **Data Persistence:** Pending.
- **How I checked:** Verified all local automated checks (`node checks/ex2.mjs`, `node checks/ex3.mjs`, `node checks/ex4.mjs`) and unit/integration test suites.

## Environment variables
| Variable | Purpose | Example / Notes |
|---|---|---|
| `PORT` | Web server port | `3000` |
| `DATABASE_URL` | PostgreSQL database connection string | `postgres://user:password@host/dbname` |
| `TEST_DATABASE_URL` | Isolated PostgreSQL test database URL | `postgres://postgres:password@localhost:5432/test_db` |
| `SESSION_SECRET` | Secret for session handling | random secure string |
| `PUBLIC_BASE_URL` | Public base URL of the app | `http://localhost:3000` |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | from Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | from Google Cloud Console |
| `GEMINI_API_KEY` | Google Gemini API key | from Google AI Studio |
| `MODEL_NAME` | Model identifier | `gemini-2.5-flash` |
| `MCP_TOKEN` | Token for MCP server authentication | bearer/token for MCP tools |

- **How I checked:** Inspected `.env.example`, `src/app.js`, and database configuration.

## fail
- **What happens when things fail:**
  - Database error: Returns HTTP 500 with user-friendly error message, without stack traces.
  - Model failure (timeout, rate limit, API error): Falls back gracefully to default event summary and fallback text, allowing manual entry.
  - Network failure during authentication or API calls: Displays clear error messages in UI.
- **How I checked:** Unit and integration tests in `src/services/aiService.test.js`, `src/services/authService.test.js`, and `src/routes/api.test.js`.

## states
- **The four states of one screen (Events List / Details / Create):**
  1. **Loading:** Spinners / indicators display upon action.
  2. **Empty:** Descriptive empty-state messages guide the user.
  3. **Error:** Human-readable error messages.
  4. **Success:** Dynamic state updates and success confirmation.
- **How I checked:** Code inspection of `src/frontend/App.jsx` and UI checklist in `docs/UI.md`.

## waterfall
- **Request waterfall (Registering for an event):**
  1. Frontend sends `POST /api/events/:id/register` with session credentials.
  2. Express route handler (`eventRoutes.js`) processes request.
  3. Service layer (`eventService.js`) validates authentication, event existence, capacity limits (`registered_count < capacity`), and duplicate registrations.
  4. Repository layer (`eventRepository.js`) executes database query/transaction.
  5. Service returns updated event details, HTTP route responds with status 200/201.
  6. Frontend updates local state.
- **How I checked:** Traced code across `src/routes/eventRoutes.js`, `src/services/eventService.js`, and `src/repositories/eventRepository.js`.

## Security
- **Security basics checked:**
  - Passwords securely hashed using `scrypt`.
  - CSRF / session protection via session maps and auth headers.
  - SQL injection prevention via parameterized queries.
  - Authorization enforced on club management and event registration.
- **How I checked:** Automated tests in `authService.test.js`, `eventRepository.test.js`, and `api.test.js`.

## gaps
- **Known gaps, ranked by risk:**
  1. **In-Memory Session Map:** Sessions are in-memory; server restarts invalidate active sessions.
- **How I checked:** Architecture review.

## Model
- **The model feature in production:**
  - **Data that leaves the app:** Event title, category, and notes. The app sends these outside to a third-party provider (Google Gemini 2.5 Flash). No personal passwords or emails ever leave the app or send outside.
  - **Pricing reference:** Estimated cost per model call: ~$0.0002.
  - **Down / fallback behavior:** Catches timeout/errors and returns a deterministic fallback.
- **How I checked:** Inspected `src/services/aiService.js` and `aiService.test.js`.

## MCP
- **The MCP server in production:**
  - **Who may call MCP tools:** Authenticated users with valid `MCP_TOKEN`.
  - **Permissions:** MCP tools share exact same service functions (`eventService.js`, `clubService.js`) and authorization rules as HTTP API.
- **How I checked:** Inspected `mcp-server/server.js`, `src/services/eventService.js`, and ran `npm test`.

## Test & Coverage Results
- **Tests:** 44 passing tests across repositories, services, and routes.
- **Coverage:** 100% service layer line, branch, and function coverage; 86.41% overall line coverage.
- **How I checked:** Executed `npm run coverage` and `npm test`.
