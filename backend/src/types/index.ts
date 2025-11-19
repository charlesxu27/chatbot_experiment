export interface Document {
  id: string;
  filename: string;
  originalName: string;
  fileType: string;
  fileSize: number;
  uploadDate: Date;
  processed: boolean;
  chunkCount: number;
  contentPreview?: string;
  metadata: Record<string, any>;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  chunkIndex: number;
  content: string;
  vectorId?: string;
  metadata: Record<string, any>;
  createdAt: Date;
}

export interface ChatSession {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  metadata: Record<string, any>;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  sources: SourceDocument[];
  createdAt: Date;
}

export interface SourceDocument {
  documentId: string;
  chunkId: string;
  filename: string;
  content: string;
  similarity: number;
  metadata: Record<string, any>;
}

export interface ProcessingResult {
  success: boolean;
  documentId: string;
  chunksCreated: number;
  error?: string;
}

export interface QueryResult {
  answer: string;
  sources: SourceDocument[];
  sessionId: string;
  messageId: string;
}

export interface EmbeddingVector {
  id: string;
  values: number[];
  metadata: {
    documentId: string;
    chunkId: string;
    content: string;
    filename: string;
    fileType: string;
    chunkIndex: number;
  };
}

export interface FileUploadRequest {
  file: Express.Multer.File;
  metadata?: Record<string, any>;
}

export interface ChatRequest {
  message: string;
  sessionId?: string;
  contextWindow?: number;
}

export interface ChatResponse {
  message: string;
  sources: SourceDocument[];
  sessionId: string;
  messageId: string;
}

export interface SearchRequest {
  query: string;
  limit?: number;
  filter?: Record<string, any>;
}

export interface SearchResult {
  chunks: DocumentChunk[];
  sources: SourceDocument[];
  totalResults: number;
}

export type SupportedFileType = 'pdf' | 'docx' | 'pptx' | 'csv' | 'txt';

export interface AppConfig {
  port: number;
  nodeEnv: string;
  openaiApiKey: string;
  pineconeApiKey: string;
  pineconeIndexName: string;
  databaseUrl: string;
  embeddingModel: string;
  embeddingDimensions: number;
  chatModel: string;
  maxTokens: number;
  temperature: number;
  chunkSize: number;
  chunkOverlap: number;
  maxFileSize: string;
}
