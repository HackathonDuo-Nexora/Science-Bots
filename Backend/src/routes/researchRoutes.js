/**
 * researchRoutes.js
 *
 * All /api/research routes wired to their controllers.
 */

import { Router } from 'express';
import {
  startResearch,
  listResearchHandler,
  getResearchById,
  streamEvents,
  getPaper,
  cancelResearchHandler,
  deleteResearchHandler,
  exportPaper,
} from '../controllers/researchController.js';

const router = Router();

// GET /api/research — session history
router.get('/', listResearchHandler);

// POST /api/research
router.post('/', startResearch);

// GET /api/research/:id
router.get('/:id', getResearchById);

// GET /api/research/:id/events  (SSE)
router.get('/:id/events', streamEvents);

// GET /api/research/:id/paper
router.get('/:id/paper', getPaper);

// GET /api/research/:id/export?format=markdown|bibtex|json|latex|html
router.get('/:id/export', exportPaper);

// POST /api/research/:id/cancel
router.post('/:id/cancel', cancelResearchHandler);

// DELETE /api/research/:id
router.delete('/:id', deleteResearchHandler);

export default router;
