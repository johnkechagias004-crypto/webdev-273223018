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
    const filters = { category: req.query.category };
    const clubs = await eventService.listClubs(filters, req.db);
    res.json(clubs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const club = await eventService.getClubDetails(req.params.id, req.db);
    res.json(club);
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const club = await eventService.createClub(req.body, req.session.user, req.db);
    res.status(201).json(club);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  try {
    const club = await eventService.updateClub(req.params.id, req.body, req.session.user, req.db);
    res.json(club);
  } catch (err) {
    const status = err.message === 'Unauthorized' ? 401 : err.message === 'Forbidden' ? 403 : err.message === 'Club not found' ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const result = await eventService.deleteClub(req.params.id, req.session.user, req.db);
    res.json(result);
  } catch (err) {
    const status = err.message === 'Unauthorized' ? 401 : err.message === 'Forbidden' ? 403 : err.message === 'Club not found' ? 404 : 400;
    res.status(status).json({ error: err.message });
  }
});

export default router;
