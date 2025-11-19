import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { testConnection, initializeDatabase } from './config/database.js';
import { testPineconeConnection, initializePineconeIndex } from './config/pinecone.js';
import { testOpenAIConnection } from './config/openai.js';
import { validateEnv } from './utils/validation.js';
import { globalErrorHandler, notFoundHandler } from './utils/errorHandler.js';
import documentRoutes from './routes/documents.js';
import chatRoutes from './routes/chat.js';

// Load environment variables
dotenv.config();

// Validate environment variables
const config = validateEnv();

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    environment: config.NODE_ENV,
  });
});

// API routes
app.use('/api/documents', documentRoutes);
app.use('/api/chat', chatRoutes);

// API info endpoint
app.get('/api', (req, res) => {
  res.json({
    name: 'RAG Chatbot API',
    version: '1.0.0',
    description: 'Backend API for RAG-powered document chatbot',
    endpoints: {
      documents: {
        'POST /api/documents/upload': 'Upload a document',
        'GET /api/documents': 'List all documents',
        'GET /api/documents/:id': 'Get document by ID',
        'DELETE /api/documents/:id': 'Delete document',
        'GET /api/documents/search': 'Search documents',
        'GET /api/documents/stats': 'Get system statistics',
      },
      chat: {
        'POST /api/chat/query': 'Send a chat query',
        'POST /api/chat/stream': 'Send a streaming chat query',
        'GET /api/chat/sessions': 'List chat sessions',
        'GET /api/chat/sessions/:id/history': 'Get chat history',
        'DELETE /api/chat/sessions/:id': 'Delete chat session',
        'DELETE /api/chat/sessions': 'Clear all sessions',
      },
    },
  });
});

// Error handling
app.use(notFoundHandler);
app.use(globalErrorHandler);

// Initialize services and start server
async function startServer() {
  try {
    console.log('🚀 Starting RAG Chatbot Server...');
    
    // Test connections
    console.log('🔗 Testing connections...');
    const [dbConnected, pineconeConnected, openaiConnected] = await Promise.all([
      testConnection(),
      testPineconeConnection(),
      testOpenAIConnection(),
    ]);

    if (!dbConnected || !pineconeConnected || !openaiConnected) {
      throw new Error('One or more services failed to connect');
    }

    // Initialize database schema
    console.log('📊 Initializing database...');
    await initializeDatabase();

    // Initialize Pinecone index
    console.log('🔍 Initializing vector index...');
    await initializePineconeIndex();

    // Start the server
    const port = config.PORT;
    app.listen(port, () => {
      console.log(`✅ Server running on port ${port}`);
      console.log(`📚 API Documentation: http://localhost:${port}/api`);
      console.log(`❤️  Health Check: http://localhost:${port}/health`);
      console.log('\n🎉 RAG Chatbot backend is ready to accept requests!');
      
      // Print helpful information
      console.log('\n📋 Quick Start:');
      console.log('1. Upload documents: POST /api/documents/upload');
      console.log('2. Start chatting: POST /api/chat/query');
      console.log('3. View documents: GET /api/documents');
      console.log('4. Check stats: GET /api/documents/stats');
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Received SIGINT. Graceful shutdown...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Received SIGTERM. Graceful shutdown...');
  process.exit(0);
});

// Start the server
startServer();

export default app;
