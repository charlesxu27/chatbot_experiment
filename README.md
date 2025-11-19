# RAG Chatbot - Complete Solution

A full-stack RAG (Retrieval-Augmented Generation) chatbot system built with modern web technologies. Upload documents and chat with your knowledge base using AI-powered semantic search and conversation.

## 🚀 Features

- **Multi-format Document Support**: PDF, DOCX, PPTX, CSV, TXT
- **Vector-powered Search**: Semantic document search using Pinecone
- **Streaming Chat**: Real-time AI responses with GPT-4
- **Modern UI**: Beautiful, responsive interface built with Next.js and Tailwind CSS
- **Document Management**: Upload, process, and manage your document library
- **Chat History**: Persistent conversation sessions
- **Source Citations**: See which documents inform each AI response

## 🏗️ Architecture

### Backend (Node.js + TypeScript)
- **Framework**: Express.js with TypeScript
- **AI/ML**: LangChain.js, OpenAI GPT-4, text-embedding-3-small
- **Vector Database**: Pinecone for semantic search
- **Database**: PostgreSQL for metadata and chat history
- **Document Processing**: Automated text extraction and chunking

### Frontend (Next.js 14+)
- **Framework**: Next.js with App Router
- **Streaming**: Vercel AI SDK for real-time responses
- **UI**: Tailwind CSS + shadcn/ui components
- **State Management**: React hooks and context
- **File Upload**: Drag & drop with progress tracking

## 📋 Prerequisites

Before starting, ensure you have:

- **Node.js 18+** installed
- **PostgreSQL** database running
- **OpenAI API key** with GPT-4 access
- **Pinecone account** and API key

## 🚀 Quick Start

### 1. Clone and Setup

```bash
git clone <your-repo-url>
cd rag-chatbot
```

### 2. Backend Setup

```bash
cd backend
npm install

# Copy environment template
cp env.example .env

# Edit .env with your credentials
# Required: OPENAI_API_KEY, PINECONE_API_KEY, DB_PASSWORD
```

### 3. Database Setup

Start PostgreSQL:
```sql
brew services start postgresql 
```

Create a PostgreSQL database:
```sql
CREATE DATABASE rag_chatbot;
```

### 4. Frontend Setup

```bash
cd ../frontend
npm install

# Copy environment template
cp env.example .env

# Edit .env if needed (defaults to localhost:3001 backend)
```

### 5. Start Development Servers

**Terminal 1 - Backend:**
```bash
cd backend
npm run dev
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm run dev
```

### 6. Access the Application

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:3001

## 📖 Usage Guide

### Step 1: Upload Documents
1. Navigate to the **Documents** tab
2. Drag & drop or browse for files (PDF, DOCX, PPTX, CSV, TXT)
3. Wait for processing to complete (documents will be chunked and vectorized)

### Step 2: Start Chatting
1. Go to the **Chat** tab
2. Ask questions about your uploaded documents
3. The AI will search relevant content and provide contextual answers
4. View source documents that informed each response

### Example Queries
- "What are the main findings in the research paper?"
- "Summarize the financial results from Q3"
- "What safety protocols are mentioned in the manual?"
- "Compare the recommendations across all documents"

## 🛠️ Configuration

### Environment Variables

**Backend (.env):**
```env
# Required
OPENAI_API_KEY=sk-...
PINECONE_API_KEY=...
PINECONE_INDEX_NAME=rag-chatbot-index
DB_PASSWORD=your_db_password

# Optional (with defaults)
PORT=3001
NODE_ENV=development
DB_HOST=localhost
DB_PORT=5432
DB_NAME=rag_chatbot
DB_USER=postgres
EMBEDDING_MODEL=text-embedding-3-small
CHAT_MODEL=gpt-4
CHUNK_SIZE=1000
CHUNK_OVERLAP=200
```

**Frontend (.env):**
```env
BACKEND_URL=http://localhost:3001
```

## 📊 System Limits

- **File Size**: 50MB per document
- **Supported Formats**: PDF, DOCX, PPTX, CSV, TXT
- **Vector Dimensions**: 1536 (OpenAI text-embedding-3-small)
- **Chunk Size**: 1000 characters with 200 character overlap
- **Context Window**: Up to 20 document chunks per query

## 🔧 Development

### Backend Commands
```bash
npm run dev      # Start development server
npm run build    # Build TypeScript
npm start        # Start production server
```

### Frontend Commands
```bash
npm run dev      # Start development server
npm run build    # Build for production
npm start        # Start production server
npm run lint     # Run ESLint
```

### Project Structure
```
rag-chatbot/
├── backend/                 # Node.js backend
│   ├── src/
│   │   ├── config/         # Database, Pinecone, OpenAI setup
│   │   ├── services/       # Business logic
│   │   ├── controllers/    # Request handlers
│   │   ├── routes/         # API routes
│   │   ├── types/          # TypeScript definitions
│   │   └── utils/          # Helper functions
│   └── package.json
├── frontend/               # Next.js frontend
│   ├── src/
│   │   ├── app/           # App router pages
│   │   ├── components/    # React components
│   │   ├── lib/           # Utilities
│   │   └── types/         # TypeScript definitions
│   └── package.json
└── README.md
```

## 🧪 Testing

### Test Document Upload
```bash
curl -X POST http://localhost:3001/api/documents/upload \
  -F "file=@test-document.pdf"
```

### Test Chat Query
```bash
curl -X POST http://localhost:3001/api/chat/query \
  -H "Content-Type: application/json" \
  -d '{"message": "What is this document about?"}'
```

### Health Check
```bash
curl http://localhost:3001/health
```

## 📈 Production Deployment

### Backend Deployment
1. Set environment variables in production
2. Use a process manager like PM2
3. Set up database connection pooling
4. Configure proper CORS settings
5. Enable HTTPS

### Frontend Deployment
1. Set `BACKEND_URL` to production backend
2. Deploy to Vercel, Netlify, or similar
3. Configure environment variables

### Database Setup
1. Use managed PostgreSQL (AWS RDS, etc.)
2. Set up automated backups
3. Configure connection pooling

### Vector Database
1. Use Pinecone's production environment
2. Monitor index capacity and performance
3. Set up proper index configuration

## 🔍 API Documentation

### Documents API
- `POST /api/documents/upload` - Upload document
- `GET /api/documents` - List documents
- `GET /api/documents/:id` - Get document details
- `DELETE /api/documents/:id` - Delete document
- `GET /api/documents/search` - Search documents
- `GET /api/documents/stats` - Get system statistics

### Chat API
- `POST /api/chat/query` - Send chat message
- `POST /api/chat/stream` - Send streaming chat message
- `GET /api/chat/sessions` - List chat sessions
- `GET /api/chat/sessions/:id/history` - Get chat history
- `DELETE /api/chat/sessions/:id` - Delete session

## 🐛 Troubleshooting

### Common Issues

**Backend won't start:**
- Check database connection
- Verify API keys are set
- Ensure PostgreSQL is running

**Document upload fails:**
- Check file size (< 50MB)
- Verify file format is supported
- Check backend logs for errors

**Chat responses are slow:**
- Check OpenAI API status
- Verify Pinecone index is responding
- Monitor backend logs

**Vector search returns no results:**
- Ensure documents are processed
- Check if Pinecone index has vectors
- Verify embedding generation

### Logs and Monitoring
- Backend logs: Check console output
- Database: Query document and chunk tables
- Pinecone: Check index statistics
- OpenAI: Monitor API usage and costs

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [LangChain](https://langchain.com/) for RAG orchestration
- [Pinecone](https://pinecone.io/) for vector database
- [OpenAI](https://openai.com/) for embeddings and chat
- [Vercel](https://vercel.com/) for AI SDK and deployment
- [Next.js](https://nextjs.org/) for the frontend framework

---

**Happy chatting with your documents! 🚀📚**
