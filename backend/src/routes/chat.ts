import { Router } from 'express';
import { ChatController } from '../controllers/chatController.js';

const router = Router();
const chatController = new ChatController();

// Chat routes
router.post('/query', chatController.processQuery);
router.post('/stream', chatController.processStreamingQuery);
router.get('/sessions', chatController.getSessions);
router.get('/sessions/:sessionId/history', chatController.getChatHistory);
router.delete('/sessions/:sessionId', chatController.deleteSession);
router.delete('/sessions', chatController.clearAllSessions);

export default router;
