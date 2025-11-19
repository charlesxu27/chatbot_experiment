import { Pinecone } from '@pinecone-database/pinecone';
import dotenv from 'dotenv';

dotenv.config();

export const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY!,
});

export const PINECONE_INDEX_NAME = process.env.PINECONE_INDEX_NAME || 'rag-chatbot-index';
export const EMBEDDING_DIMENSIONS = parseInt(process.env.EMBEDDING_DIMENSIONS || '1536');

// Initialize Pinecone index
export async function initializePineconeIndex() {
  try {
    // Check if index exists
    const indexes = await pinecone.listIndexes();
    const indexExists = indexes.indexes?.some(index => index.name === PINECONE_INDEX_NAME);

    if (!indexExists) {
      console.log(`Creating Pinecone index: ${PINECONE_INDEX_NAME}`);
      
      await pinecone.createIndex({
        name: PINECONE_INDEX_NAME,
        dimension: EMBEDDING_DIMENSIONS,
        metric: 'cosine',
        spec: {
          serverless: {
            cloud: 'aws',
            region: 'us-east-1'
          }
        }
      });
      
      console.log('✅ Pinecone index created successfully');
      
      // Wait for index to be ready
      await new Promise(resolve => setTimeout(resolve, 10000));
    } else {
      console.log('✅ Pinecone index already exists');
    }

    return pinecone.index(PINECONE_INDEX_NAME);
  } catch (error) {
    console.error('❌ Pinecone initialization failed:', error);
    throw error;
  }
}

export async function testPineconeConnection() {
  try {
    const indexes = await pinecone.listIndexes();
    console.log('✅ Pinecone connected successfully');
    return true;
  } catch (error) {
    console.error('❌ Pinecone connection failed:', error);
    return false;
  }
}
