export interface Document {
  id: string;
  filename: string;
  originalName: string;
  fileType: string;
  fileSize: number;
  uploadDate: string;
  processed: boolean;
  chunkCount: number;
  contentPreview?: string;
  metadata: Record<string, any>;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  sources: SourceDocument[];
  createdAt: string;
}

export interface SourceDocument {
  documentId: string;
  chunkId: string;
  filename: string;
  content: string;
  similarity: number;
  metadata: Record<string, any>;
}

export interface ChatSession {
  id: string;
  createdAt: string;
  updatedAt: string;
  message_count?: number;
  last_message_at?: string;
  metadata: Record<string, any>;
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

export interface UploadProgress {
  file: File;
  progress: number;
  status: 'uploading' | 'processing' | 'completed' | 'error';
  error?: string;
  documentId?: string;
}

export interface SystemStats {
  totalDocuments: number;
  processedDocuments: number;
  totalChunks: number;
  vectorIndex: {
    totalVectors: number;
    dimension: number;
    indexFullness: number;
  };
}
