import { Request, Response } from 'express';
import { RAGService } from '../services/ragService.js';
import { ChatRequest } from '../types/index.js';

export class ChatController {
  private ragService: RAGService;

  constructor() {
    this.ragService = new RAGService();
  }

  processQuery = async (req: Request, res: Response): Promise<void> => {
    try {
      const { message, sessionId, contextWindow } = req.body as ChatRequest;

      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'Message is required and must be a string' });
        return;
      }

      const chatRequest: ChatRequest = {
        message: message.trim(),
        sessionId,
        contextWindow: contextWindow || 5,
      };

      const response = await this.ragService.processQuery(chatRequest);
      res.json(response);
    } catch (error) {
      console.error('Chat query error:', error);
      res.status(500).json({ 
        error: 'Failed to process chat query',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };

  processStreamingQuery = async (req: Request, res: Response): Promise<void> => {
    try {
      const { message, sessionId, contextWindow } = req.body as ChatRequest;

      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'Message is required and must be a string' });
        return;
      }

      // Set up SSE headers
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Cache-Control',
      });

      const chatRequest: ChatRequest = {
        message: message.trim(),
        sessionId,
        contextWindow: contextWindow || 5,
      };

      await this.ragService.processStreamingQuery(
        chatRequest,
        (token: string) => {
          // Send token as SSE event
          res.write(`data: ${JSON.stringify({ type: 'token', content: token })}\n\n`);
        },
        (response) => {
          // Send final response
          res.write(`data: ${JSON.stringify({ type: 'complete', ...response })}\n\n`);
          res.end();
        }
      );
    } catch (error) {
      console.error('Streaming chat query error:', error);
      res.write(`data: ${JSON.stringify({ 
        type: 'error', 
        error: 'Failed to process streaming query',
        details: error instanceof Error ? error.message : 'Unknown error'
      })}\n\n`);
      res.end();
    }
  };

  getChatHistory = async (req: Request, res: Response): Promise<void> => {
    try {
      const { sessionId } = req.params;

      if (!sessionId) {
        res.status(400).json({ error: 'Session ID is required' });
        return;
      }

      const history = await this.ragService.getChatHistory(sessionId);
      res.json(history);
    } catch (error) {
      console.error('Get chat history error:', error);
      res.status(500).json({ 
        error: 'Failed to retrieve chat history',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };

  getSessions = async (req: Request, res: Response): Promise<void> => {
    try {
      const sessions = await this.ragService.getSessions();
      res.json(sessions);
    } catch (error) {
      console.error('Get sessions error:', error);
      res.status(500).json({ 
        error: 'Failed to retrieve sessions',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };

  deleteSession = async (req: Request, res: Response): Promise<void> => {
    try {
      const { sessionId } = req.params;

      if (!sessionId) {
        res.status(400).json({ error: 'Session ID is required' });
        return;
      }

      const deleted = await this.ragService.deleteSession(sessionId);
      
      if (deleted) {
        res.json({ message: 'Session deleted successfully' });
      } else {
        res.status(404).json({ error: 'Session not found' });
      }
    } catch (error) {
      console.error('Delete session error:', error);
      res.status(500).json({ 
        error: 'Failed to delete session',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };

  clearAllSessions = async (req: Request, res: Response): Promise<void> => {
    try {
      await this.ragService.clearAllSessions();
      res.json({ message: 'All sessions cleared successfully' });
    } catch (error) {
      console.error('Clear sessions error:', error);
      res.status(500).json({ 
        error: 'Failed to clear sessions',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };
}
