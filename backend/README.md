# RAG Chatbot Backend

A powerful RAG (Retrieval-Augmented Generation) chatbot backend built with Node.js, TypeScript, LangChain, Pinecone, and OpenAI.

## Features

- 📄 **Multi-format Document Support**: PDF, DOCX, PPTX, CSV, TXT
- 🔍 **Vector Search**: Powered by Pinecone for semantic document search
- 🤖 **AI Chat**: GPT-4 powered conversational AI with document context
- 🔄 **Streaming Responses**: Real-time chat with Server-Sent Events
- 📊 **PostgreSQL Storage**: Metadata and chat history persistence
- 🚀 **REST API**: Complete API for document management and chat

## Tech Stack

- **Runtime**: Node.js with TypeScript
- **Framework**: Express.js
- **AI/ML**: LangChain, OpenAI GPT-4, text-embedding-3-small
- **Vector Database**: Pinecone
- **Database**: PostgreSQL
- **Document Processing**: pdf-parse, mammoth, csv-parse

## Quick Start

### 1. Prerequisites

- Node.js 18+
- PostgreSQL database
- OpenAI API key
- Pinecone account and API key

### 2. Environment Setup

Copy the environment template and fill in your credentials:

```bash
cp env.example .env
```

Required environment variables:
```env
# OpenAI
OPENAI_API_KEY=your_openai_api_key_here

# Pinecone
PINECONE_API_KEY=your_pinecone_api_key_here
PINECONE_INDEX_NAME=rag-chatbot-index

# PostgreSQL
DB_HOST=localhost
DB_PORT=5432
DB_NAME=rag_chatbot
DB_USER=postgres
DB_PASSWORD=your_password

# Server
PORT=3001
NODE_ENV=development
```

### 3. Database Setup

Create a PostgreSQL database:
```sql
CREATE DATABASE rag_chatbot;
```

The application will automatically create the required tables on startup.

### 4. Install Dependencies

```bash
npm install
```

### 5. Start Development Server

```bash
npm run dev
```

The server will start on `http://localhost:3001` and automatically:
- Connect to all services (PostgreSQL, Pinecone, OpenAI)
- Initialize database schema
- Create/verify Pinecone index

## API Endpoints

### Documents

- `POST /api/documents/upload` - Upload a document
- `GET /api/documents` - List all documents
- `GET /api/documents/:id` - Get specific document
- `DELETE /api/documents/:id` - Delete document
- `GET /api/documents/search?query=...` - Search documents
- `GET /api/documents/stats` - Get system statistics

### Chat

- `POST /api/chat/query` - Send chat query (non-streaming)
- `POST /api/chat/stream` - Send chat query (streaming)
- `GET /api/chat/sessions` - List chat sessions
- `GET /api/chat/sessions/:id/history` - Get chat history
- `DELETE /api/chat/sessions/:id` - Delete session
- `DELETE /api/chat/sessions` - Clear all sessions

### System

- `GET /health` - Health check
- `GET /api` - API documentation

## Usage Examples

### Upload a Document

```bash
curl -X POST http://localhost:3001/api/documents/upload \
  -F "file=@document.pdf"
```

### Send a Chat Query

```bash
curl -X POST http://localhost:3001/api/chat/query \
  -H "Content-Type: application/json" \
  -d '{"message": "What is this document about?"}'
```

### Search Documents

```bash
curl "http://localhost:3001/api/documents/search?query=artificial intelligence&limit=5"
```

## Document Processing Pipeline

1. **Upload** → Document uploaded via REST API
2. **Parse** → Text extraction based on file type
3. **Chunk** → Text split into manageable chunks
4. **Embed** → Generate vector embeddings with OpenAI
5. **Store** → Save to Pinecone (vectors) and PostgreSQL (metadata)

## Chat Pipeline

1. **Query** → User sends a question
2. **Search** → Find relevant document chunks using vector similarity
3. **Context** → Prepare context from retrieved chunks
4. **Generate** → GPT-4 generates response with context
5. **Stream** → Response streamed back to client

## Development

### Available Scripts

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build TypeScript to JavaScript
- `npm start` - Start production server
- `npm test` - Run tests

### Project Structure

```
src/
├── config/         # Configuration files
├── controllers/    # Request handlers
├── routes/         # API routes
├── services/       # Business logic
├── types/          # TypeScript type definitions
├── utils/          # Utility functions
└── server.ts       # Main application entry
```

## Production Deployment

1. Set `NODE_ENV=production`
2. Use a process manager like PM2
3. Set up proper logging
4. Configure database connection pooling
5. Use HTTPS and proper CORS settings

## Troubleshooting

### Common Issues

1. **Database Connection Failed**
   - Verify PostgreSQL is running
   - Check database credentials
   - Ensure database exists

2. **Pinecone Connection Failed**
   - Verify API key and environment
   - Check index name matches configuration

3. **OpenAI API Errors**
   - Verify API key is valid
   - Check account has sufficient credits

4. **File Upload Errors**
   - Check file size limits (50MB default)
   - Verify supported file types

### Monitoring

Check system health:
```bash
curl http://localhost:3001/health
```

Get system statistics:
```bash
curl http://localhost:3001/api/documents/stats
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make changes and add tests
4. Submit a pull request

## License

MIT License - see LICENSE file for details
