# Club Events — University Student Clubs and Events

## Project option

Club events.

## Goals

- Allow students to create and join clubs and organize campus events.
- Help students discover upcoming campus events and clubs.
- Provide secure account registration and authentication.
- Allow club organizers to manage events with capacity limits.
- Use an AI model to suggest event titles, summaries, and tags.
- Expose project functionality through an HTTP API and an MCP server.

## Non-goals

- The application will not provide ticketing or payment processing.
- The application will not replace official university administrative systems.
- The application will not include live video streaming.
- The application will not support real-time messaging.
- The application will not automatically publish AI-generated content.
- The application will not support administrator access to private passwords.

## Constraints

- The backend will use Node.js and Express.
- The frontend will use React.
- SQLite will be used for local data storage.
- Users must authenticate before registering for events or creating clubs.
- Passwords must be securely hashed and never stored as plain text.
- Google OAuth will provide an additional sign-in option.
- The application must validate all user input.
- Only club organizers may manage their own clubs and events.
- Event registrations must never exceed the available capacity.
- The HTTP API and MCP tools must call the same service functions.
- API keys and secrets must be stored in environment variables.
- Automated tests must verify the acceptance criteria.

## The model feature

- Model: Google Gemini 2.5 Flash, text-based language model.
- Input: The user provides event details, category, and notes.
- Output: The model generates an AI-generated title, summary, and tags for the event.
- When it fails: If the model is slow, unavailable, rate-limited, or produces an invalid result, the application displays a clear message and allows the user to enter details manually. The AI result is always reviewed before publication.

## Auth

- Local: Users register and sign in using an email address and password. Passwords are securely hashed using bcrypt. Invalid credentials must not create a session.
- Provider: Google OAuth 2.0 allows users to sign in with their Google accounts.
- Linking: If the same user wants to sign in using both methods, the application requires verification and explicit account linking. A matching email address alone must not automatically merge accounts. Both methods then reference the same user record.

## MCP tools

| Tool | What it does | Who may call it |
| --- | --- | --- |
| list_clubs | Lists available clubs and optionally filters them by category. | Authenticated users |
| get_club | Retrieves detailed information about a selected club. | Authenticated users |
| create_club | Creates a club after validating its title and description. | Authenticated users |
| list_events | Lists upcoming campus events and filters by club or category. | Authenticated users |
| get_event | Retrieves detailed event information, including capacity. | Authenticated users |
| create_event | Creates an event with capacity limits and optional AI title/summary/tags. | Club organizers |
| register_event | Registers the authenticated student for an event if capacity permits. | Authenticated users |
| cancel_registration | Cancels the student's registration for an event. | Registered users |

All MCP tools must call the same service functions as the HTTP API.

MCP authentication uses MCP_TOKEN, and operations must respect the permissions of the authenticated user.

## UI

Frontend stack: React, HTML, CSS and JavaScript.

The application will include the following screens:

1. Login and registration screen: Users can create an account, sign in with email and password or use Google sign-in.
2. Clubs list screen: Users can browse and filter available student clubs.
3. Club details screen: Users can view club information and upcoming events.
4. Events list screen: Users can browse campus events.
5. Event details screen: Users can view event information and register or cancel registration.
6. Create event screen: Organizers can create events and generate AI titles, summaries, and tags.
7. Profile screen: Users can view account information and linked authentication methods.

The interface will include form validation, loading indicators, empty states and clear error messages.

The detailed UI checklist will be maintained in docs/UI.md.

## Architecture

Planned architecture:

Frontend → HTTP Routes → Service Layer → Data Access Layer → SQLite Database.

Example request: A student registers for an event.

1. `src/frontend/pages/EventDetails.jsx` sends the request.
2. `src/routes/eventRoutes.js` receives the HTTP request.
3. `src/services/eventService.js` validates permissions and available capacity.
4. `src/repositories/eventRepository.js` performs database operations.
5. `src/db/database.js` manages the SQLite database connection.
6. The service returns the result to the HTTP route.
7. The frontend displays confirmation or an error.

The MCP server will call `eventService.js` for the same operation rather than implementing separate database rules.

## Acceptance criteria

- [AC-1] A user who registers with a valid email and password sees a success message, and exactly one new user record with a hashed password appears in the `users` table.
- [AC-2] A user who enters incorrect login credentials sees an authentication error, no session is created, and no user data is modified.
- [AC-3] A user who successfully signs in using Google is authenticated, and a corresponding verified provider identity is associated with a user record.
- [AC-4] A user who links a Google account to an existing local account after verification can use both login methods, and the database still contains only one user account.
- [AC-5] An authenticated user who opens the events screen sees the available events from the database, and no database records are modified.
- [AC-6] An organizer who creates an event with valid information sees it in the list, and exactly one event record is inserted into the `events` table.
- [AC-7] A student who registers for an event with available capacity sees a success message, and exactly one new registration record appears in the `registrations` table.
- [AC-8] A student who tries to register for a full event sees "This event is full", and no new registration record is created.
- [AC-9] A student who tries to register for the same event twice receives an informative message, and the database retains only one registration record.
- [AC-10] A student who cancels their event registration sees confirmation, and their record is removed from the `registrations` table.
- [AC-11] An organizer who requests an AI-generated title, summary, and tags receives editable suggestions, and database records are not changed until explicitly saved.
- [AC-12] An organizer who requests AI assistance while the model provider is unavailable sees a failure message and can enter details manually, without creating an incomplete event record.

## Slice 1: sign-in and events list screen

Scope:

- Implement local account registration and sign-in.
- Implement Google sign-in and verified account linking.
- Create initial database tables for users, clubs, and events.
- Display available clubs and events.
- Add basic automated tests for AC-1 through AC-5.

## Traceability

| Criterion | Test |
| --- | --- |
| AC-1 | AC-1 valid registration stores a hashed password |
| AC-2 | AC-2 invalid login does not create a session |
| AC-3 | AC-3 Google sign-in creates or retrieves a user |
| AC-4 | AC-4 account linking keeps one user record |
| AC-5 | AC-5 event list displays stored events |
| AC-6 | AC-6 event creation inserts one record |
| AC-7 | AC-7 registering for an available event succeeds |
| AC-8 | AC-8 registering for a full event is rejected |
| AC-9 | AC-9 duplicate registrations are prevented |

## Spec vs result

Adapted domain from study groups to club events (clubs, events, registrations, capacity limits, AI title/summary/tags).
