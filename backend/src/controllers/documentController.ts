import { Request, Response } from 'express';
import { DocumentProcessor } from '../services/documentProcessor.js';
import { VectorService } from '../services/vectorService.js';

export class DocumentController {
  private documentProcessor: DocumentProcessor;
  private vectorService: VectorService;

  constructor() {
    this.documentProcessor = new DocumentProcessor();
    this.vectorService = new VectorService();
  }

  uploadDocument = async (req: Request, res: Response): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }

      // Validate file type
      const allowedTypes = ['.pdf', '.docx', '.pptx', '.csv', '.txt'];
      const fileExtension = req.file.originalname.toLowerCase().split('.').pop();
      
      if (!fileExtension || !allowedTypes.includes(`.${fileExtension}`)) {
        res.status(400).json({ 
          error: 'Unsupported file type. Allowed types: PDF, DOCX, PPTX, CSV, TXT' 
        });
        return;
      }

      // Process the document
      const result = await this.documentProcessor.processDocument(req.file);

      if (result.success) {
        // Process embeddings in background
        this.processEmbeddings(result.documentId);
        
        res.status(201).json({
          message: 'Document uploaded and processing started',
          documentId: result.documentId,
          chunksCreated: result.chunksCreated,
        });
      } else {
        res.status(500).json({
          error: 'Failed to process document',
          details: result.error,
        });
      }
    } catch (error) {
      console.error('Upload error:', error);
      res.status(500).json({ 
        error: 'Internal server error during upload',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };

  private async processEmbeddings(documentId: string): Promise<void> {
    try {
      await this.vectorService.processDocumentChunks(documentId);
      console.log(`✅ Embeddings processed for document: ${documentId}`);
    } catch (error) {
      console.error(`❌ Failed to process embeddings for document ${documentId}:`, error);
    }
  }

  getDocuments = async (req: Request, res: Response): Promise<void> => {
    try {
      const documents = await this.documentProcessor.getDocuments();
      res.json(documents);
    } catch (error) {
      console.error('Get documents error:', error);
      res.status(500).json({ 
        error: 'Failed to retrieve documents',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };

  getDocument = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      
      if (!id) {
        res.status(400).json({ error: 'Document ID is required' });
        return;
      }

      const document = await this.documentProcessor.getDocument(id);
      
      if (!document) {
        res.status(404).json({ error: 'Document not found' });
        return;
      }

      res.json(document);
    } catch (error) {
      console.error('Get document error:', error);
      res.status(500).json({ 
        error: 'Failed to retrieve document',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };

  deleteDocument = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      
      if (!id) {
        res.status(400).json({ error: 'Document ID is required' });
        return;
      }

      // Delete vectors first
      await this.vectorService.deleteDocumentVectors(id);
      
      // Delete document and chunks from database
      const deleted = await this.documentProcessor.deleteDocument(id);
      
      if (deleted) {
        res.json({ message: 'Document deleted successfully' });
      } else {
        res.status(404).json({ error: 'Document not found' });
      }
    } catch (error) {
      console.error('Delete document error:', error);
      res.status(500).json({ 
        error: 'Failed to delete document',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };

  searchDocuments = async (req: Request, res: Response): Promise<void> => {
    try {
      const { query, limit = 5 } = req.query;
      
      if (!query || typeof query !== 'string') {
        res.status(400).json({ error: 'Search query is required' });
        return;
      }

      const sources = await this.vectorService.searchSimilarChunks(
        query,
        parseInt(limit as string) || 5
      );

      res.json({
        query,
        results: sources,
        totalResults: sources.length,
      });
    } catch (error) {
      console.error('Search documents error:', error);
      res.status(500).json({ 
        error: 'Failed to search documents',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };

  getStats = async (req: Request, res: Response): Promise<void> => {
    try {
      const [documents, indexStats] = await Promise.all([
        this.documentProcessor.getDocuments(),
        this.vectorService.getIndexStats(),
      ]);

      const processedDocuments = documents.filter(doc => doc.processed);
      const totalChunks = documents.reduce((sum, doc) => sum + (doc.chunkCount || 0), 0);

      res.json({
        totalDocuments: documents.length,
        processedDocuments: processedDocuments.length,
        totalChunks,
        vectorIndex: indexStats,
      });
    } catch (error) {
      console.error('Get stats error:', error);
      res.status(500).json({ 
        error: 'Failed to retrieve stats',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  };
}
