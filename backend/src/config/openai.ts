import { OpenAIEmbeddings } from '@langchain/openai';
import { ChatOpenAI } from '@langchain/openai';
import dotenv from 'dotenv';

dotenv.config();

// Initialize OpenAI embeddings
export const embeddings = new OpenAIEmbeddings({
  apiKey: process.env.OPENAI_API_KEY,
  model: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
  dimensions: parseInt(process.env.EMBEDDING_DIMENSIONS || '1536'),
});

// Initialize OpenAI chat model
export const chatModel = new ChatOpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  model: process.env.CHAT_MODEL || 'gpt-4',
  temperature: parseFloat(process.env.TEMPERATURE || '0.7'),
  maxTokens: parseInt(process.env.MAX_TOKENS || '2000'),
  streaming: true,
});

// Test OpenAI connection
export async function testOpenAIConnection() {
  try {
    // Test embeddings
    const testEmbedding = await embeddings.embedQuery('test');
    console.log('✅ OpenAI Embeddings connected successfully');
    
    // Test chat model
    const testResponse = await chatModel.invoke('Hello');
    console.log('✅ OpenAI Chat model connected successfully');
    
    return true;
  } catch (error) {
    console.error('❌ OpenAI connection failed:', error);
    return false;
  }
}
