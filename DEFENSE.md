# Defence notes

## What it does

Club Events helps university students find events, register and cancel their registrations. Organisers can create, edit and delete events.

## The three files I will open

1. `src/services/eventService.js`, because it contains the event rules.
2. `src/routes/eventRoutes.js`, because it handles HTTP requests.
3. `src/frontend/App.jsx`, because it contains the user interface.

## Decisions I can defend

- Stack: Node.js, Express and React, because they use JavaScript.
- Where the rules live: In the service layer, making them easier to test.
- Authentication and authorization: Users sign in, and only owners can edit their events.
- The model, and why that one: Gemini is suitable for generating event titles, summaries and tags.
- What the MCP server exposes, and what it deliberately does not: Application tools without unrestricted database access.
- The database shape: Users, clubs, events and registrations. PostgreSQL is used in production.

## How I know it works

All 50 tests passed. The service layer has 100% coverage and overall line coverage is 87%, exceeding the required 80%. Coverage measures how much of the code is executed during testing, while assertions verify the expected behaviour.

## What is wrong with it

The AI provider has usage limits, and the free hosting service can be slow after periods of inactivity.

## The thing in this repository I did not write and cannot explain

I used an AI agent to help build the application. I still need to understand database transactions in more detail.