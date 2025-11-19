import { ChatPromptTemplate } from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { RunnableSequence } from '@langchain/core/runnables';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../config/database.js';
import { chatModel } from '../config/openai.js';
import { VectorService } from './vectorService.js';
import { 
  ChatRequest, 
  ChatResponse, 
  SourceDocument, 
  ChatSession, 
  ChatMessage 
} from '../types/index.js';

export class RAGService {
  private vectorService: VectorService;
  private ragChain!: RunnableSequence;

  constructor() {
    this.vectorService = new VectorService();
    this.initializeRAGChain();
  }

  private initializeRAGChain(): void {
    // Create the RAG prompt template
    const prompt = ChatPromptTemplate.fromTemplate(`
You are a helpful AI assistant that answers questions based on the provided documents. 
Use the following context to answer the user's question. If the answer is not found in the context, 
say so clearly. Always cite your sources by referencing the specific document names when providing information.

Context:
{context}

Question: {question}

Answer:`);

    // Create the RAG chain
    this.ragChain = RunnableSequence.from([
      {
        context: (input: { question: string; context: string }) => input.context,
        question: (input: { question: string; context: string }) => input.question,
      },
      prompt,
      chatModel,
      new StringOutputParser(),
    ]);
  }

  async processQuery(request: ChatRequest): Promise<ChatResponse> {
    try {
      // Get or create chat session
      const sessionId = await this.getOrCreateSession(request.sessionId);

      // Store user message
      const userMessageId = await this.saveMessage(
        sessionId, 
        'user', 
        request.message, 
        []
      );

      // Search for relevant chunks
      const sources = await this.vectorService.searchSimilarChunks(
        request.message,
        request.contextWindow || 5
      );

      // Prepare context from sources
      const context = this.prepareContext(sources);

      // Generate response using RAG chain
      const answer = await this.ragChain.invoke({
        question: request.message,
        context,
      });

      // Store assistant response
      const assistantMessageId = await this.saveMessage(
        sessionId,
        'assistant',
        answer,
        sources
      );

      return {
        message: answer,
        sources,
        sessionId,
        messageId: assistantMessageId,
      };
    } catch (error) {
      console.error('Error processing query:', error);
      throw new Error('Failed to process query');
    }
  }

  async processStreamingQuery(
    request: ChatRequest,
    onToken: (token: string) => void,
    onComplete: (response: ChatResponse) => void
  ): Promise<void> {
    try {
      // Get or create chat session
      const sessionId = await this.getOrCreateSession(request.sessionId);

      // Store user message
      const userMessageId = await this.saveMessage(
        sessionId, 
        'user', 
        request.message, 
        []
      );

      // Search for relevant chunks
      const sources = await this.vectorService.searchSimilarChunks(
        request.message,
        request.contextWindow || 5
      );

      // Prepare context from sources
      const context = this.prepareContext(sources);

      // Generate streaming response
      let fullResponse = '';
      const stream = await this.ragChain.stream({
        question: request.message,
        context,
      });

      for await (const chunk of stream) {
        fullResponse += chunk;
        onToken(chunk);
      }

      // Store assistant response
      const assistantMessageId = await this.saveMessage(
        sessionId,
        'assistant',
        fullResponse,
        sources
      );

      const response: ChatResponse = {
        message: fullResponse,
        sources,
        sessionId,
        messageId: assistantMessageId,
      };

      onComplete(response);
    } catch (error) {
      console.error('Error processing streaming query:', error);
      throw new Error('Failed to process streaming query');
    }
  }

  private prepareContext(sources: SourceDocument[]): string {
    if (sources.length === 0) {
      return 'No relevant documents found.';
    }

    return sources
      .map((source) => 
        `Source: ${source.filename}\n${source.content}\n`
      )
      .join('\n---\n\n');
  }

  private async getOrCreateSession(sessionId?: string): Promise<string> {
    const client = await pool.connect();
    
    try {
      if (sessionId) {
        // Check if session exists
        const result = await client.query(
          'SELECT id FROM chat_sessions WHERE id = $1',
          [sessionId]
        );
        
        if (result.rows.length > 0) {
          // Update last accessed time
          await client.query(
            'UPDATE chat_sessions SET updated_at = CURRENT_TIMESTAMP WHERE id = $1',
            [sessionId]
          );
          return sessionId;
        }
      }

      // Create new session
      const newSessionId = uuidv4();
      await client.query(
        'INSERT INTO chat_sessions (id) VALUES ($1)',
        [newSessionId]
      );
      
      return newSessionId;
    } finally {
      client.release();
    }
  }

  private async saveMessage(
    sessionId: string,
    role: 'user' | 'assistant',
    content: string,
    sources: SourceDocument[]
  ): Promise<string> {
    const client = await pool.connect();
    
    try {
      const messageId = uuidv4();
      
      await client.query(
        `INSERT INTO chat_messages (id, session_id, role, content, sources)
         VALUES ($1, $2, $3, $4, $5)`,
        [messageId, sessionId, role, content, JSON.stringify(sources)]
      );
      
      return messageId;
    } finally {
      client.release();
    }
  }

  async getChatHistory(sessionId: string): Promise<ChatMessage[]> {
    const client = await pool.connect();
    
    try {
      const result = await client.query(
        `SELECT * FROM chat_messages 
         WHERE session_id = $1 
         ORDER BY created_at ASC`,
        [sessionId]
      );
      
      return result.rows.map(row => ({
        ...row,
        sources: JSON.parse(row.sources || '[]'),
      })) as ChatMessage[];
    } finally {
      client.release();
    }
  }

  async getSessions(): Promise<ChatSession[]> {
    const client = await pool.connect();
    
    try {
      const result = await client.query(
        `SELECT cs.*, 
                COUNT(cm.id) as message_count,
                MAX(cm.created_at) as last_message_at
         FROM chat_sessions cs
         LEFT JOIN chat_messages cm ON cs.id = cm.session_id
         GROUP BY cs.id
         ORDER BY cs.updated_at DESC`
      );
      
      return result.rows as ChatSession[];
    } finally {
      client.release();
    }
  }

  async deleteSession(sessionId: string): Promise<boolean> {
    const client = await pool.connect();
    
    try {
      // Delete messages first (foreign key constraint)
      await client.query('DELETE FROM chat_messages WHERE session_id = $1', [sessionId]);
      
      // Delete session
      const result = await client.query('DELETE FROM chat_sessions WHERE id = $1', [sessionId]);
      
      return (result.rowCount ?? 0) > 0;
    } finally {
      client.release();
    }
  }

  async clearAllSessions(): Promise<void> {
    const client = await pool.connect();
    
    try {
      await client.query('DELETE FROM chat_messages');
      await client.query('DELETE FROM chat_sessions');
      console.log('✅ Cleared all chat sessions');
    } finally {
      client.release();
    }
  }
}
