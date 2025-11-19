import { Index } from '@pinecone-database/pinecone';
import { pool } from '../config/database.js';
import { embeddings } from '../config/openai.js';
import { pinecone, PINECONE_INDEX_NAME } from '../config/pinecone.js';
import { DocumentChunk, EmbeddingVector, SourceDocument } from '../types/index.js';

export class VectorService {
  private index: Index;

  constructor() {
    this.index = pinecone.index(PINECONE_INDEX_NAME);
  }

  async initializeIndex(): Promise<void> {
    try {
      // Test index connection
      const stats = await this.index.describeIndexStats();
      console.log('✅ Vector index initialized:', stats);
    } catch (error) {
      console.error('❌ Vector index initialization failed:', error);
      throw error;
    }
  }

  async processDocumentChunks(documentId: string): Promise<void> {
    const client = await pool.connect();
    
    try {
      // Get unprocessed chunks
      const result = await client.query(
        `SELECT * FROM document_chunks 
         WHERE document_id = $1 AND vector_id IS NULL
         ORDER BY chunk_index`,
        [documentId]
      );
      
      // Map database results to TypeScript interface (snake_case to camelCase)
      const chunks: DocumentChunk[] = result.rows.map(row => ({
        id: row.id,
        documentId: row.document_id, // Map snake_case to camelCase
        chunkIndex: row.chunk_index,
        content: row.content,
        vectorId: row.vector_id,
        metadata: row.metadata,
        createdAt: row.created_at
      }));
      
      if (chunks.length === 0) {
        console.log('No chunks to process for document:', documentId);
        return;
      }

      console.log(`Found ${chunks.length} chunks to process for document ${documentId}`);

      // Process chunks in batches to avoid rate limits
      const batchSize = 10;
      for (let i = 0; i < chunks.length; i += batchSize) {
        const batch = chunks.slice(i, i + batchSize);
        await this.processBatch(batch);
      }

      console.log(`✅ Processed ${chunks.length} chunks for document ${documentId}`);
    } finally {
      client.release();
    }
  }

  private async processBatch(chunks: DocumentChunk[]): Promise<void> {
    try {
      // Generate embeddings for all chunks in the batch
      const texts = chunks.map(chunk => chunk.content);
      const embedVectors = await embeddings.embedDocuments(texts);

      // Get document metadata for each chunk
      const documentIds = chunks.map(chunk => chunk.documentId);
      const documentsMetadata = await this.getDocumentsMetadata(documentIds);

      // Prepare vectors for Pinecone
      const vectors: EmbeddingVector[] = chunks.map((chunk, index) => {
        const docMetadata = documentsMetadata.find(doc => doc.id === chunk.documentId);
        
        return {
          id: chunk.id,
          values: embedVectors[index]!,
          metadata: {
            documentId: chunk.documentId,
            chunkId: chunk.id,
            content: chunk.content,
            filename: docMetadata?.original_name || 'unknown',
            fileType: docMetadata?.file_type || 'unknown',
            chunkIndex: chunk.chunkIndex,
          },
        };
      });

      // Upsert to Pinecone
      await this.index.upsert(vectors);

      // Update database with vector IDs
      await this.updateChunkVectorIds(chunks);

    } catch (error) {
      console.error('Error processing batch:', error);
      throw error;
    }
  }

  private async getDocumentsMetadata(documentIds: string[]) {
    const client = await pool.connect();
    
    try {
      const uniqueIds = [...new Set(documentIds)];
      const placeholders = uniqueIds.map((_, index) => `$${index + 1}`).join(',');
      
      const result = await client.query(
        `SELECT id, original_name, file_type FROM documents WHERE id IN (${placeholders})`,
        uniqueIds
      );
      
      return result.rows;
    } finally {
      client.release();
    }
  }

  private async updateChunkVectorIds(chunks: DocumentChunk[]): Promise<void> {
    const client = await pool.connect();
    
    try {
      for (const chunk of chunks) {
        await client.query(
          'UPDATE document_chunks SET vector_id = $1 WHERE id = $2',
          [chunk.id, chunk.id]
        );
      }
    } finally {
      client.release();
    }
  }

  async searchSimilarChunks(
    query: string, 
    topK: number = 5, 
    filter?: Record<string, any>
  ): Promise<SourceDocument[]> {
    try {
      // Generate embedding for the query
      const queryEmbedding = await embeddings.embedQuery(query);

      // Search in Pinecone
      const searchResponse = await this.index.query({
        vector: queryEmbedding,
        topK,
        includeMetadata: true,
        filter,
      });

      // Convert results to SourceDocument format
      const sources: SourceDocument[] = searchResponse.matches?.map(match => ({
        documentId: match.metadata?.documentId as string,
        chunkId: match.metadata?.chunkId as string,
        filename: match.metadata?.filename as string,
        content: match.metadata?.content as string,
        similarity: match.score || 0,
        metadata: {
          fileType: match.metadata?.fileType,
          chunkIndex: match.metadata?.chunkIndex,
        },
      })) || [];

      return sources;
    } catch (error) {
      console.error('Error searching similar chunks:', error);
      throw error;
    }
  }

  async deleteDocumentVectors(documentId: string): Promise<void> {
    const client = await pool.connect();
    
    try {
      // Get all chunk IDs for the document
      const result = await client.query(
        'SELECT id FROM document_chunks WHERE document_id = $1',
        [documentId]
      );
      
      const chunkIds = result.rows.map(row => row.id);
      
      if (chunkIds.length > 0) {
        // Delete from Pinecone
        await this.index.deleteMany(chunkIds);
        console.log(`✅ Deleted ${chunkIds.length} vectors for document ${documentId}`);
      }
    } finally {
      client.release();
    }
  }

  async getIndexStats() {
    try {
      const stats = await this.index.describeIndexStats();
      return {
        totalVectors: stats.totalRecordCount || 0,
        dimension: stats.dimension || 0,
        indexFullness: stats.indexFullness || 0,
      };
    } catch (error) {
      console.error('Error getting index stats:', error);
      throw error;
    }
  }

  async clearIndex(): Promise<void> {
    try {
      await this.index.deleteAll();
      console.log('✅ Cleared all vectors from index');
    } catch (error) {
      console.error('Error clearing index:', error);
      throw error;
    }
  }
}
