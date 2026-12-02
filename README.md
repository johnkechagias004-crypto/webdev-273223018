# Club Events — University Student Clubs and Events

Club Events is a web application for university students to create, discover, and join student clubs and campus events.

## Features

- **Clubs & Events Management:** Create and discover student clubs, browse upcoming events, and register/cancel event registrations with capacity limits.
- **Authentication:** Secure local registration and login with password hashing (`scrypt`), plus Google OAuth sign-in and account linking.
- **AI Integration:** Google Gemini 2.5 Flash powered event title, summary, and tag suggestions with robust timeout handling and deterministic fallback.
- **MCP Server:** Model Context Protocol server sharing the same service layer and authorization rules as the HTTP API.
- **Testing & Coverage:** Comprehensive automated unit and integration tests with 100% service layer coverage and 86% overall line coverage.

## Project Status

- **Deployment:** Pending.
- **Data Persistence:** Pending.
- **Tests & Checks:** All automated checks (Ex 2, Ex 3, Ex 4) and test suites pass successfully.

## Commands

- Install: `npm install`
- Run Web App: `npm start` (or Vite dev server)
- Run MCP Server: `npm run mcp`
- Test Suite: `npm test`
- Coverage Report: `npm run coverage`
- Self-Checks:
  - Exercise 2: `node checks/ex2.mjs`
  - Exercise 3: `node checks/ex3.mjs`
  - Exercise 4: `node checks/ex4.mjs`
  - Exercise 5: `node checks/ex5.mjs`
  - Project Check: `node checks/project.mjs`
