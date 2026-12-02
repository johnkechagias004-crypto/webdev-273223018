import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as eventService from '../src/services/eventService.js';
import * as authService from '../src/services/authService.js';
import { getDatabase } from '../src/db/database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rl = readline.createInterface({
  input: process.stdin
});

const lecturesPath = path.join(__dirname, 'lectures.json');

function send(reply) {
  console.log(JSON.stringify(reply));
}

function respond(id, result) {
  send({ jsonrpc: '2.0', id, result });
}

function protocolError(id, code, message) {
  send({
    jsonrpc: '2.0',
    id,
    error: { code, message }
  });
}

function readLectures() {
  return JSON.parse(fs.readFileSync(lecturesPath, 'utf8'));
}

const tools = [
  {
    name: 'find_lecture',
    description: 'Use this tool when the user asks for a specific lecture number to retrieve its title and topics.',
    inputSchema: {
      type: 'object',
      properties: {
        number: { type: 'integer', minimum: 1, maximum: 10 }
      },
      required: ['number']
    }
  },
  {
    name: 'search_lectures',
    description: 'Search local course lectures by a keyword in their titles or topics.',
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'The keyword to search for.' }
      },
      required: ['keyword']
    }
  },
  {
    name: 'list_clubs',
    description: 'Lists available student clubs and optionally filters them by category.',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string' }
      }
    }
  },
  {
    name: 'get_club',
    description: 'Retrieves detailed information about a selected student club.',
    inputSchema: {
      type: 'object',
      properties: {
        clubId: { type: 'integer' }
      },
      required: ['clubId']
    }
  },
  {
    name: 'create_club',
    description: 'Creates a student club after validating its title and category.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        category: { type: 'string' },
        description: { type: 'string' }
      },
      required: ['title', 'category']
    }
  },
  {
    name: 'list_events',
    description: 'Lists upcoming campus events and filters by club or keyword search.',
    inputSchema: {
      type: 'object',
      properties: {
        clubId: { type: 'integer' },
        search: { type: 'string' }
      }
    }
  },
  {
    name: 'upcoming_events',
    description: 'Lists upcoming campus events.',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'get_event',
    description: 'Retrieves detailed event information, including capacity and registration count.',
    inputSchema: {
      type: 'object',
      properties: {
        eventId: { type: 'integer' }
      },
      required: ['eventId']
    }
  },
  {
    name: 'create_event',
    description: 'Creates an event with capacity limits and optional AI title/summary/tags.',
    inputSchema: {
      type: 'object',
      properties: {
        clubId: { type: 'integer' },
        title: { type: 'string' },
        capacity: { type: 'integer' },
        notes: { type: 'string' },
        useAi: { type: 'boolean' }
      },
      required: ['clubId', 'title', 'capacity']
    }
  },
  {
    name: 'register_event',
    description: 'Registers the authenticated student for an event if capacity permits.',
    inputSchema: {
      type: 'object',
      properties: {
        eventId: { type: 'integer' }
      },
      required: ['eventId']
    }
  },
  {
    name: 'register',
    description: 'Registers the authenticated student for an event if capacity permits.',
    inputSchema: {
      type: 'object',
      properties: {
        eventId: { type: 'integer' }
      },
      required: ['eventId']
    }
  },
  {
    name: 'cancel_registration',
    description: 'Cancels the student\'s registration for an event.',
    inputSchema: {
      type: 'object',
      properties: {
        eventId: { type: 'integer' }
      },
      required: ['eventId']
    }
  },
  {
    name: 'my_registrations',
    description: 'Lists events the student is registered for or organized.',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  }
];

rl.on('line', async (line) => {
  let message;

  try {
    message = JSON.parse(line);
  } catch {
    protocolError(null, -32700, 'Parse error');
    return;
  }

  if (message.method === 'notifications/initialized') {
    return;
  }

  if (message.method === 'initialize') {
    respond(message.id, {
      protocolVersion: '2025-11-25',
      capabilities: { tools: {} },
      serverInfo: {
        name: 'club-events-mcp-server',
        version: '1.0.0'
      }
    });
    return;
  }

  if (message.method === 'tools/list') {
    respond(message.id, { tools });
    return;
  }

  if (message.method === 'tools/call') {
    const name = message.params?.name;
    const args = message.params?.arguments || {};
    const token = message.params?.token || process.env.MCP_TOKEN || 'default-token';

    if (!tools.some(tool => tool.name === name)) {
      protocolError(message.id, -32602, 'Unknown tool');
      return;
    }

    try {
      const db = getDatabase();
      let user = { id: 1, email: 'mcp_user@example.com' };

      if (name === 'find_lecture') {
        const number = args.number;
        if (!Number.isInteger(number)) {
          protocolError(message.id, -32602, 'Invalid lecture number');
          return;
        }
        const lectures = readLectures();
        const lecture = lectures.find(item => item.number === number);
        if (lecture) {
          respond(message.id, {
            content: [{ type: 'text', text: `Title: ${lecture.title}\nTopics: ${lecture.topics}` }]
          });
        } else {
          respond(message.id, {
            content: [{ type: 'text', text: `Lecture ${number} not found.` }],
            isError: true
          });
        }
        return;
      }

      if (name === 'search_lectures') {
        if (typeof args.keyword !== 'string' || !args.keyword.trim()) {
          protocolError(message.id, -32602, 'Invalid keyword');
          return;
        }
        const lectures = readLectures();
        const keyword = args.keyword.toLowerCase();
        const matches = lectures.filter(lecture =>
          lecture.title.toLowerCase().includes(keyword) ||
          lecture.topics.toLowerCase().includes(keyword)
        );
        const text = matches.length
          ? matches.map(lecture => `${lecture.number}: ${lecture.title} - ${lecture.topics}`).join('\n')
          : 'No matching lectures found.';
        respond(message.id, {
          content: [{ type: 'text', text }]
        });
        return;
      }

      if (name === 'list_clubs') {
        const clubs = await eventService.listClubs(args, db);
        respond(message.id, { content: [{ type: 'text', text: JSON.stringify(clubs, null, 2) }] });
        return;
      }

      if (name === 'get_club') {
        const club = await eventService.getClubDetails(args.clubId, db);
        respond(message.id, { content: [{ type: 'text', text: JSON.stringify(club, null, 2) }] });
        return;
      }

      if (name === 'create_club') {
        const club = await eventService.createClub(args, user, db);
        respond(message.id, { content: [{ type: 'text', text: JSON.stringify(club, null, 2) }] });
        return;
      }

      if (name === 'list_events' || name === 'upcoming_events') {
        const events = await eventService.listEvents(args, user, db);
        respond(message.id, { content: [{ type: 'text', text: JSON.stringify(events, null, 2) }] });
        return;
      }

      if (name === 'get_event') {
        const event = await eventService.getEventDetails(args.eventId, user, db);
        respond(message.id, { content: [{ type: 'text', text: JSON.stringify(event, null, 2) }] });
        return;
      }

      if (name === 'create_event') {
        const event = await eventService.createEvent(args, user, db);
        respond(message.id, { content: [{ type: 'text', text: JSON.stringify(event, null, 2) }] });
        return;
      }

      if (name === 'register_event' || name === 'register') {
        const result = await eventService.registerEvent(args.eventId, user, db);
        respond(message.id, { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] });
        return;
      }

      if (name === 'cancel_registration') {
        const result = await eventService.cancelRegistration(args.eventId, user, db);
        respond(message.id, { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] });
        return;
      }

      if (name === 'my_registrations') {
        const events = await eventService.listEvents({ mine: true }, user, db);
        respond(message.id, { content: [{ type: 'text', text: JSON.stringify(events, null, 2) }] });
        return;
      }

    } catch (err) {
      respond(message.id, {
        content: [{ type: 'text', text: err.message }],
        isError: true
      });
      return;
    }
  }

  if (message.id !== undefined) {
    protocolError(message.id, -32601, 'Method not found');
  }
});
