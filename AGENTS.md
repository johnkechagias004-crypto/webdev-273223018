# Instructions for the agent

Read this file at the start of every session. Keep it short and correct; update it when the project changes.

## Project

Club Events is a web application for university students to create, discover, and join student clubs and campus events.

See `SPEC.md` for goals, non-goals and acceptance criteria.

## Commands

- Install: `npm install`
- Run Web App: `npm start`
- Test: `npm test`
- Coverage: `npm run coverage`
- Exercise 2 check: `node checks/ex2.mjs`
- Exercise 3 check: `node checks/ex3.mjs`
- Exercise 4 check: `node checks/ex4.mjs`
- MCP server: `npm run mcp`

## Conventions

- Use JavaScript with clear and descriptive names.
- Use camelCase for variables and functions.
- Use PascalCase for React components.
- Keep HTTP routes in src/routes/.
- Keep business rules and validation in src/services/.
- Keep database operations in src/repositories/.
- Keep frontend components in src/frontend/.
- Return consistent JSON responses and appropriate HTTP status codes.
- HTTP routes and MCP tools must share the same service functions.
- Never hardcode passwords, API keys or secrets.

## Layers

The application layers:

- Frontend: src/frontend/
- HTTP routes: src/routes/
- Service layer: src/services/
- Data access: src/repositories/
- Database: src/db/
- MCP server: mcp-server/

Requests arrive two ways and both end in the same place:

- HTTP route handler → service → data access → database
- MCP tool → **the same service** → data access → database

A route handler reads the request and turns a result into a status code. A service holds the rules and knows nothing about HTTP or MCP. Only the data layer writes SQL.

An MCP tool must never access the database directly.

## The model feature

- Provider: Google Gemini 2.5 Flash.
- The provider is configured in `src/services/aiService.js`.
- The key comes from an environment variable and is never committed or logged.
- Every call has a timeout and a deterministic fallback, so the app still works when the provider is down or rate-limited.
- The model's output is re-checked against real data before anything is saved or shown.
- Tests never call the provider: they pass in a fake client (`global.fetch`).

## The MCP server

- Lives in `mcp-server/`, grew out of Exercise 1.
- Provides tools for clubs and events calling shared service functions.
- No application tool may access the database directly.
- Authentication uses `MCP_TOKEN`.
- Application tools enforce exactly the same authorization rules as the HTTP API.

## Tests and coverage

- Every acceptance criterion in `SPEC.md` has an id like `AC-3`, and must have a test whose title contains that id.
- The required coverage gate is 100% of the service layer and 80% overall.
- A test is evidence. Changing a test so the code passes destroys the evidence.

## Always ask before

- deleting files or folders
- editing a migration that has already run
- installing or removing dependencies
- pushing, tagging or changing CI
- anything that touches secrets or `.env`
- changing an authentication or authorization rule
- adding, renaming or removing an MCP tool
- changing a coverage threshold
- sending user data to a third-party model

## Never

- commit secrets, passwords, API keys or an OAuth client secret
- weaken or delete a test to make it pass
- lower a coverage threshold or switch off a CI job to make the build green
- add an MCP tool that reaches past the service layer
- log a prompt that contains somebody's personal data
