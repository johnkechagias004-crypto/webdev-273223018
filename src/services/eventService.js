import * as clubRepo from '../repositories/clubRepository.js';
import * as eventRepo from '../repositories/eventRepository.js';
import * as aiService from './aiService.js';
import { getDatabase } from '../db/database.js';

export async function listClubs(filters = {}, db = null) {
  return await clubRepo.listClubs(filters, db);
}

export async function getClubDetails(clubId, db = null) {
  const club = await clubRepo.findClubById(clubId, db);
  if (!club) {
    throw new Error('Club not found');
  }
  return club;
}

export async function createClub(data, user, db = null) {
  if (!user || !user.id) {
    throw new Error('Unauthorized');
  }
  if (!data.title || !data.category) {
    throw new Error('Title and category are required');
  }
  const clubId = await clubRepo.createClub(data.title, data.category, data.description || '', user.id, db);
  return await clubRepo.findClubById(clubId, db);
}

export async function updateClub(clubId, data, user, db = null) {
  if (!user || !user.id) {
    throw new Error('Unauthorized');
  }
  const club = await clubRepo.findClubById(clubId, db);
  if (!club) {
    throw new Error('Club not found');
  }
  if (club.owner_id !== user.id) {
    throw new Error('Forbidden');
  }
  if (!data.title || !data.category) {
    throw new Error('Title and category are required');
  }
  return await clubRepo.updateClub(clubId, data.title, data.category, data.description || '', db);
}

export async function deleteClub(clubId, user, db = null) {
  if (!user || !user.id) {
    throw new Error('Unauthorized');
  }
  const club = await clubRepo.findClubById(clubId, db);
  if (!club) {
    throw new Error('Club not found');
  }
  if (club.owner_id !== user.id) {
    throw new Error('Forbidden');
  }
  const events = await eventRepo.listEvents({ clubId }, null, db);
  if (events && events.length > 0) {
    throw new Error('Cannot delete club with associated events');
  }
  await clubRepo.deleteClub(clubId, db);
  return { success: true };
}

export async function listEvents(filters = {}, user = null, db = null) {
  return await eventRepo.listEvents(filters, user, db);
}

export async function getEventDetails(eventId, user = null, db = null) {
  const event = await eventRepo.findEventById(eventId, db);
  if (!event) {
    throw new Error('Event not found');
  }
  let isRegistered = false;
  if (user && user.id) {
    const database = db || getDatabase();
    const res = await database.query('SELECT id FROM registrations WHERE event_id = $1 AND user_id = $2', [Number(eventId), Number(user.id)]);
    isRegistered = res.rows.length > 0;
  }
  return { ...event, isRegistered };
}

export async function createEvent(data, user, db = null) {
  if (!user || !user.id) {
    throw new Error('Unauthorized');
  }
  if (!data.clubId || !data.title || data.capacity === undefined) {
    throw new Error('Club ID, title and capacity are required');
  }

  let title = data.title;
  let summary = data.summary || '';
  let tags = data.tags || '';

  if (data.useAi && aiService) {
    const aiResult = await aiService.generateEventSuggestions(data.title, data.category || 'General', data.notes || '');
    if (aiResult) {
      title = aiResult.title || title;
      summary = aiResult.summary || summary;
      tags = aiResult.tags || tags;
    }
  }

  const eventId = await eventRepo.createEvent(data.clubId, title, summary, tags, Number(data.capacity), user.id, db);
  return await eventRepo.findEventById(eventId, db);
}

export async function updateEvent(eventId, data, user, db = null) {
  if (!user || !user.id) {
    throw new Error('Unauthorized');
  }
  const event = await eventRepo.findEventById(eventId, db);
  if (!event) {
    throw new Error('Event not found');
  }
  if (event.owner_id !== user.id) {
    throw new Error('Forbidden');
  }

  await eventRepo.updateEvent(eventId, user.id, data, db);
  return await eventRepo.findEventById(eventId, db);
}

export async function deleteEvent(eventId, user, db = null) {
  if (!user || !user.id) {
    throw new Error('Unauthorized');
  }
  const event = await eventRepo.findEventById(eventId, db);
  if (!event) {
    throw new Error('Event not found');
  }
  if (event.owner_id !== user.id) {
    throw new Error('Forbidden');
  }
  const regCount = Number(event.registration_count || 0);
  if (regCount > 0) {
    throw new Error('Cannot delete event with active registrations');
  }
  await eventRepo.deleteEvent(eventId, db);
  return { success: true };
}

export async function registerEvent(eventId, user, db = null) {
  if (!user || !user.id) {
    throw new Error('Unauthorized');
  }
  await eventRepo.addRegistration(eventId, user.id, db);
  return await getEventDetails(eventId, user, db);
}

export async function cancelRegistration(eventId, user, db = null) {
  if (!user || !user.id) {
    throw new Error('Unauthorized');
  }
  await eventRepo.removeRegistration(eventId, user.id, db);
  return await getEventDetails(eventId, user, db);
}
