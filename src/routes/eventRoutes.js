import express from 'express';
import * as eventService from '../services/eventService.js';

const router = express.Router();

function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

router.get('/', async (req, res) => {
  try {
    const user = req.session && req.session.user ? req.session.user : null;
    const filters = {
      clubId: req.query.clubId,
      search: req.query.search,
      mine: req.query.mine === 'true'
    };
    const events = await eventService.listEvents(filters, user, req.db);
    res.json(events);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const user = req.session && req.session.user ? req.session.user : null;
    const event = await eventService.getEventDetails(req.params.id, user, req.db);
    res.json(event);
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const event = await eventService.createEvent(req.body, req.session.user, req.db);
    res.status(201).json(event);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  try {
    const event = await eventService.updateEvent(req.params.id, req.body, req.session.user, req.db);
    res.json(event);
  } catch (err) {
    const status = err.message.includes('Forbidden') ? 403 : err.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const result = await eventService.deleteEvent(req.params.id, req.session.user, req.db);
    res.json(result);
  } catch (err) {
    const status = err.message === 'Unauthorized' ? 401 : err.message === 'Forbidden' ? 403 : err.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

router.post('/:id/register', requireAuth, async (req, res) => {
  try {
    const result = await eventService.registerEvent(req.params.id, req.session.user, req.db);
    res.status(200).json(result);
  } catch (err) {
    const status = err.message === 'This event is full' ? 400 : err.message.includes('not found') ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

router.post('/:id/cancel', requireAuth, async (req, res) => {
  try {
    const result = await eventService.cancelRegistration(req.params.id, req.session.user, req.db);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
