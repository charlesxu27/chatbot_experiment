import fs from 'fs/promises';
import path from 'path';
import * as pdfjs from 'pdfjs-dist';
import mammoth from 'mammoth';
import { parse as csvParse } from 'csv-parse/sync';
import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { v4 as uuidv4 } from 'uuid';
import { createWorker } from 'tesseract.js';
import pdf2pic from 'pdf2pic';
import { parse } from 'node-html-parser';
import { pool } from '../config/database.js';
import { embeddings } from '../config/openai.js';
import { SupportedFileType, Document, DocumentChunk, ProcessingResult } from '../types/index.js';

export class DocumentProcessor {
  private textSplitter: RecursiveCharacterTextSplitter;
  private readonly logger: {
    info: (message: string, meta?: any) => void;
    warn: (message: string, meta?: any) => void;
    error: (message: string, meta?: any) => void;
  };

  constructor() {
    this.textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: parseInt(process.env.CHUNK_SIZE || '1000'),
      chunkOverlap: parseInt(process.env.CHUNK_OVERLAP || '200'),
      separators: ['\n\n', '\n', ' ', ''],
    });

    // Simple logger implementation
    this.logger = {
      info: (message: string, meta?: any) => {
        console.log(`[INFO] ${new Date().toISOString()} - ${message}`, meta ? JSON.stringify(meta) : '');
      },
      warn: (message: string, meta?: any) => {
        console.warn(`[WARN] ${new Date().toISOString()} - ${message}`, meta ? JSON.stringify(meta) : '');
      },
      error: (message: string, meta?: any) => {
        console.error(`[ERROR] ${new Date().toISOString()} - ${message}`, meta ? JSON.stringify(meta) : '');
      }
    };
  }

  async processDocument(file: Express.Multer.File): Promise<ProcessingResult> {
    const documentId = uuidv4();
    const startTime = Date.now();
    
    this.logger.info('Starting document processing', {
      documentId,
      filename: file.originalname,
      fileSize: file.size,
      mimeType: file.mimetype
    });

    try {
      // Validate file
      this.validateFile(file);
      
      // Save document metadata to database
      this.logger.info('Saving document metadata', { documentId });
      const document = await this.saveDocumentMetadata(documentId, file);
      
      // Extract text content
      this.logger.info('Extracting text content', { documentId, fileType: document.fileType });
      const content = await this.extractText(file);
      
      if (!content || content.trim().length === 0) {
        throw new Error('No text content could be extracted from the document');
      }
      
      this.logger.info('Text extraction completed', { 
        documentId, 
        contentLength: content.length,
        contentPreview: content.substring(0, 100) + '...'
      });
      
      // Split into chunks
      this.logger.info('Splitting content into chunks', { documentId });
      const chunks = await this.textSplitter.splitText(content);
      
      if (chunks.length === 0) {
        throw new Error('Content splitting resulted in no chunks');
      }
      
      this.logger.info('Content splitting completed', { 
        documentId, 
        chunkCount: chunks.length,
        avgChunkLength: Math.round(chunks.reduce((sum, chunk) => sum + chunk.length, 0) / chunks.length)
      });
      
      // Process chunks and save to database and vector store
      this.logger.info('Processing and saving chunks', { documentId });
      const processedChunks = await this.processChunks(documentId, chunks, file.originalname, file.mimetype);
      
      // Update document as processed
      await this.markDocumentProcessed(documentId, processedChunks.length, content.substring(0, 500));
      
      const processingTime = Date.now() - startTime;
      this.logger.info('Document processing completed successfully', {
        documentId,
        chunksCreated: processedChunks.length,
        processingTimeMs: processingTime
      });
      
      return {
        success: true,
        documentId,
        chunksCreated: processedChunks.length,
      };
    } catch (error) {
      const processingTime = Date.now() - startTime;
      this.logger.error('Document processing failed', {
        documentId,
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        processingTimeMs: processingTime,
        filename: file.originalname
      });
      
      // Clean up on error
      try {
      await this.cleanupFailedDocument(documentId);
        this.logger.info('Cleanup completed for failed document', { documentId });
      } catch (cleanupError) {
        this.logger.error('Failed to cleanup after document processing error', {
          documentId,
          cleanupError: cleanupError instanceof Error ? cleanupError.message : 'Unknown cleanup error'
        });
      }
      
      return {
        success: false,
        documentId,
        chunksCreated: 0,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  private validateFile(file: Express.Multer.File): void {
    if (!file) {
      throw new Error('No file provided');
    }
    
    if (!file.buffer || file.buffer.length === 0) {
      throw new Error('File buffer is empty');
    }
    
    if (!file.originalname) {
      throw new Error('File name is missing');
    }
    
    const maxSize = 50 * 1024 * 1024; // 50MB
    if (file.size > maxSize) {
      throw new Error(`File size (${file.size} bytes) exceeds maximum allowed size (${maxSize} bytes)`);
    }
    
    const allowedExtensions = ['.pdf', '.docx', '.pptx', '.csv', '.txt'];
    const fileExtension = path.extname(file.originalname).toLowerCase();
    
    if (!allowedExtensions.includes(fileExtension)) {
      throw new Error(`File type ${fileExtension} is not supported. Allowed types: ${allowedExtensions.join(', ')}`);
    }
  }

  private async extractText(file: Express.Multer.File): Promise<string> {
    const fileExtension = path.extname(file.originalname).toLowerCase();
    
    switch (fileExtension) {
      case '.pdf':
        return this.extractFromPDF(file.buffer);
      case '.docx':
        return this.extractFromDocx(file.buffer);
      case '.pptx':
        return this.extractFromPptx(file.buffer);
      case '.csv':
        return this.extractFromCsv(file.buffer);
      case '.txt':
        return file.buffer.toString('utf-8');
      default:
        throw new Error(`Unsupported file type: ${fileExtension}`);
    }
  }

  private async extractFromPDF(buffer: Buffer): Promise<string> {
    try {
      // First attempt: Extract text directly using pdfjs-dist
      this.logger.info('Attempting direct PDF text extraction');
      const textContent = await this.extractPdfText(buffer);
      
      // If we got meaningful text, return it
      if (textContent.length > 50) {
        this.logger.info('Direct PDF extraction successful', { contentLength: textContent.length });
        return this.normalizeWhitespace(textContent);
      }
      
      // Fallback: Use OCR for scanned PDFs or PDFs with minimal text
      this.logger.warn('PDF appears to be scanned or has minimal text, falling back to OCR', {
        directExtractionLength: textContent.length
      });
      
      const ocrContent = await this.extractPdfWithOCR(buffer);
      this.logger.info('OCR PDF extraction completed', { contentLength: ocrContent.length });
      return ocrContent;
      
    } catch (error) {
      this.logger.error('PDF extraction failed completely', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      throw new Error(`Failed to extract text from PDF: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async extractPdfText(buffer: Buffer): Promise<string> {
    const uint8Array = new Uint8Array(buffer);
      const loadingTask = pdfjs.getDocument({ data: uint8Array });
      const pdf = await loadingTask.promise;
      
      let fullText = '';
      
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();
        
      // Enhanced text extraction with positioning and structure
      const textItems = textContent.items as any[];
      let pageText = '';
      let lastY = -1;
      
      for (const item of textItems) {
        // Add line breaks for new lines (different Y positions)
        if (lastY !== -1 && Math.abs(item.transform[5] - lastY) > 5) {
          pageText += '\n';
        }
        
        pageText += item.str + ' ';
        lastY = item.transform[5];
      }
      
      fullText += pageText.trim() + '\n\n';
      }
      
      return fullText.trim();
  }

  private async extractPdfWithOCR(buffer: Buffer): Promise<string> {
    let worker: any = null;
    const tempFiles: string[] = [];
    
    try {
      this.logger.info('Starting PDF to image conversion for OCR');
      
      // Convert PDF to images
      const convert = pdf2pic.fromBuffer(buffer, {
        density: 300,           // High DPI for better OCR
        saveFilename: 'page',
        savePath: '/tmp',
        format: 'png',
        width: 2000,
        height: 2000
      });
      
      const pages = await convert.bulk(-1); // Convert all pages
      this.logger.info('PDF converted to images', { pageCount: pages.length });
      
      // Initialize Tesseract worker
      this.logger.info('Initializing OCR worker');
      worker = await createWorker('eng');
      
      let fullText = '';
      let successfulPages = 0;
      
      for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        try {
          this.logger.info(`Processing page ${i + 1}/${pages.length} with OCR`);
          const { data: { text } } = await worker.recognize(page.path);
          
          if (text.trim()) {
            fullText += text + '\n\n';
            successfulPages++;
          }
          
          // Track temp file for cleanup
          if (page.path) {
            tempFiles.push(page.path);
          }
        } catch (ocrError) {
          this.logger.warn(`OCR failed for page ${page.name}`, {
            error: ocrError instanceof Error ? ocrError.message : 'Unknown OCR error'
          });
        }
      }
      
      this.logger.info('OCR processing completed', {
        totalPages: pages.length,
        successfulPages,
        extractedTextLength: fullText.length
      });
      
      if (successfulPages === 0) {
        throw new Error('OCR failed to extract text from any page');
      }
      
      return this.normalizeWhitespace(fullText);
      
    } catch (error) {
      this.logger.error('OCR extraction error', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      throw new Error(`Failed to extract text from PDF using OCR: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      // Cleanup resources
      if (worker) {
        try {
          await worker.terminate();
        } catch (terminateError) {
          this.logger.warn('Failed to terminate OCR worker', {
            error: terminateError instanceof Error ? terminateError.message : 'Unknown error'
          });
        }
      }
      
      // Clean up temporary image files
      for (const tempFile of tempFiles) {
        try {
          await fs.unlink(tempFile);
        } catch (unlinkError) {
          this.logger.warn('Failed to cleanup temporary file', {
            file: tempFile,
            error: unlinkError instanceof Error ? unlinkError.message : 'Unknown error'
          });
        }
      }
    }
  }

  private async extractFromDocx(buffer: Buffer): Promise<string> {
    try {
      this.logger.info('Attempting enhanced DOCX extraction with structure preservation');
      const content = await this.extractDocxWithStructure(buffer);
      this.logger.info('Enhanced DOCX extraction successful', { contentLength: content.length });
      return content;
    } catch (error) {
      this.logger.warn('Enhanced DOCX extraction failed, falling back to basic extraction', {
        error: error instanceof Error ? error.message : 'Unknown error'
      });
      
      try {
        const content = await this.extractDocxBasic(buffer);
        this.logger.info('Basic DOCX extraction successful', { contentLength: content.length });
        return content;
      } catch (fallbackError) {
        this.logger.error('All DOCX extraction methods failed', {
          enhancedError: error instanceof Error ? error.message : 'Unknown error',
          basicError: fallbackError instanceof Error ? fallbackError.message : 'Unknown error'
        });
        throw new Error(`Failed to extract text from DOCX: ${fallbackError instanceof Error ? fallbackError.message : 'Unknown error'}`);
      }
    }
  }

  private async extractDocxWithStructure(buffer: Buffer): Promise<string> {
    // Extract to HTML to preserve structure
    const htmlResult = await mammoth.convertToHtml({ buffer }, {
      styleMap: [
        "p[style-name='Heading 1'] => h1:fresh",
        "p[style-name='Heading 2'] => h2:fresh", 
        "p[style-name='Heading 3'] => h3:fresh",
        "p[style-name='Heading 4'] => h4:fresh",
        "p[style-name='Heading 5'] => h5:fresh",
        "p[style-name='Heading 6'] => h6:fresh",
        "p[style-name='Title'] => h1.title:fresh",
        "p[style-name='Subtitle'] => h2.subtitle:fresh"
      ],
      includeDefaultStyleMap: true
    });

    if (!htmlResult.value) {
      throw new Error('No HTML content extracted');
    }

    // Parse HTML and extract structured content
    const root = parse(htmlResult.value);
    let structuredText = '';

    // Process elements in order, preserving structure
    const processElement = (element: any, level = 0): void => {
      if (!element) return;

      const tagName = element.tagName?.toLowerCase();
      const text = element.text?.trim();

      if (!text && !element.children?.length) return;

      // Handle different element types
      switch (tagName) {
        case 'h1':
        case 'h2': 
        case 'h3':
        case 'h4':
        case 'h5':
        case 'h6':
          if (text) {
            const headerLevel = '='.repeat(parseInt(tagName[1]));
            structuredText += `\n${headerLevel} ${text} ${headerLevel}\n\n`;
          }
          break;
          
        case 'p':
          if (text) {
            structuredText += `${text}\n\n`;
          }
          break;
          
        case 'table':
          structuredText += '\n[TABLE]\n';
          if (element.children) {
            element.children.forEach((child: any) => processElement(child, level + 1));
          }
          structuredText += '[/TABLE]\n\n';
          break;
          
        case 'tr':
          if (element.children) {
            const rowText = element.children
              .map((cell: any) => cell.text?.trim() || '')
              .filter((t: string) => t)
              .join(' | ');
            if (rowText) {
              structuredText += `${rowText}\n`;
            }
          }
          break;
          
        case 'ul':
        case 'ol':
          structuredText += '\n[LIST]\n';
          if (element.children) {
            element.children.forEach((child: any) => processElement(child, level + 1));
          }
          structuredText += '[/LIST]\n\n';
          break;
          
        case 'li':
          if (text) {
            structuredText += `• ${text}\n`;
          }
          break;
          
        default:
          // Process children for other elements
          if (element.children) {
            element.children.forEach((child: any) => processElement(child, level + 1));
          } else if (text && !['html', 'body', 'div', 'span'].includes(tagName)) {
            structuredText += `${text}\n`;
          }
      }
    };

    // Process all child elements
    if (root.children) {
      root.children.forEach(child => processElement(child));
    }

    return this.normalizeWhitespace(structuredText);
  }

  private async extractDocxBasic(buffer: Buffer): Promise<string> {
    try {
      const result = await mammoth.extractRawText({ buffer });
      const normalized = this.normalizeWhitespace(result.value || '');
      if (normalized.length > 0) return normalized;
      
      // Final fallback: convert to HTML then strip tags
      const html = await mammoth.convertToHtml({ buffer });
      return this.normalizeWhitespace((html.value || '').replace(/<[^>]+>/g, ' '));
    } catch (error) {
      throw new Error('Failed to extract text from DOCX');
    }
  }

  private async extractFromPptx(buffer: Buffer): Promise<string> {
    try {
      this.logger.info('Attempting enhanced PPTX extraction');
      const content = await this.extractPptxWithStructure(buffer);
      this.logger.info('PPTX extraction successful', { contentLength: content.length });
      return content;
    } catch (error) {
      this.logger.error('PPTX extraction failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      throw new Error(`Failed to extract text from PPTX: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async extractPptxWithStructure(buffer: Buffer): Promise<string> {
      const zip = await JSZip.loadAsync(buffer);
    
    // Get slide files and sort them properly
      const slideFiles = Object.keys(zip.files)
        .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
        .sort((a, b) => {
          const na = parseInt(a.match(/slide(\d+)\.xml/)?.[1] || '0', 10);
          const nb = parseInt(b.match(/slide(\d+)\.xml/)?.[1] || '0', 10);
          return na - nb;
        });

    // Also get slide layouts and masters for better context
    const slideLayouts = Object.keys(zip.files)
      .filter((k) => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(k));
    
    const slideMasters = Object.keys(zip.files)
      .filter((k) => /^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(k));

    const parser = new XMLParser({ 
      ignoreAttributes: false,
      parseAttributeValue: false,
      trimValues: true
    });
    
    let presentationText = '';
    
    // Process each slide with enhanced structure detection
    for (let i = 0; i < slideFiles.length; i++) {
      const slidePath = slideFiles[i];
        const file = zip.file(slidePath);
        if (!file) continue;
      
        const xml = await file.async('text');
        const json = parser.parse(xml);

      presentationText += `\n=== SLIDE ${i + 1} ===\n\n`;
      
      // Extract structured content from slide
      const slideContent = this.extractSlideContent(json);
      presentationText += slideContent;
      
      presentationText += '\n\n';
    }
    
    return this.normalizeWhitespace(presentationText);
  }

  private extractSlideContent(slideJson: any): string {
    const content: string[] = [];
    const titleTexts: string[] = [];
    const bodyTexts: string[] = [];
    const otherTexts: string[] = [];

    const extractTextFromShape = (shape: any, isTitle = false): void => {
      if (!shape) return;

      // Check if this shape contains text
      const textBody = shape['p:txBody'] || shape['a:txBody'];
      if (textBody) {
        const paragraphs = textBody['a:p'];
        if (paragraphs) {
          const paraArray = Array.isArray(paragraphs) ? paragraphs : [paragraphs];
          
          for (const para of paraArray) {
            const textRuns = para['a:r'];
            if (textRuns) {
              const runArray = Array.isArray(textRuns) ? textRuns : [textRuns];
              const paraText = runArray
                .map((run: any) => run['a:t'] || '')
                .filter((text: string) => text.trim())
                .join(' ');
              
              if (paraText.trim()) {
                if (isTitle) {
                  titleTexts.push(paraText.trim());
                } else {
                  bodyTexts.push(paraText.trim());
                }
              }
            }
          }
        }
      }

      // Also check for direct text nodes
      this.collectTextNodes(shape, (text: string) => {
        if (text.trim()) {
          otherTexts.push(text.trim());
        }
      });
    };

    // Navigate through the slide structure
    const spTree = slideJson?.['p:sld']?.['p:cSld']?.['p:spTree'];
    if (spTree) {
      // Process shapes
      const shapes = spTree['p:sp'];
      if (shapes) {
        const shapeArray = Array.isArray(shapes) ? shapes : [shapes];
        
        for (const shape of shapeArray) {
          // Check if this is a title placeholder
          const nvSpPr = shape['p:nvSpPr'];
          const phType = nvSpPr?.['p:nvPr']?.['p:ph']?.['@_type'];
          
          const isTitle = phType === 'title' || phType === 'ctrTitle';
          extractTextFromShape(shape, isTitle);
        }
      }

      // Process group shapes
      const groupShapes = spTree['p:grpSp'];
      if (groupShapes) {
        const groupArray = Array.isArray(groupShapes) ? groupShapes : [groupShapes];
        for (const group of groupArray) {
          const groupShapeList = group['p:sp'];
          if (groupShapeList) {
            const groupShapeArray = Array.isArray(groupShapeList) ? groupShapeList : [groupShapeList];
            for (const shape of groupShapeArray) {
              extractTextFromShape(shape);
            }
          }
        }
      }
    }

    // Build structured output
    if (titleTexts.length > 0) {
      content.push(`TITLE: ${titleTexts.join(' ')}`);
    }
    
    if (bodyTexts.length > 0) {
      content.push(`CONTENT:\n${bodyTexts.join('\n')}`);
    }
    
    if (otherTexts.length > 0) {
      const uniqueOtherTexts = otherTexts.filter(text => 
        !titleTexts.some(title => title.includes(text)) &&
        !bodyTexts.some(body => body.includes(text))
      );
      
      if (uniqueOtherTexts.length > 0) {
        content.push(`ADDITIONAL:\n${uniqueOtherTexts.join('\n')}`);
      }
    }

    return content.join('\n\n');
  }

  private collectTextNodes(node: any, callback: (text: string) => void): void {
    if (node == null) return;
    
    if (typeof node === 'string') {
      callback(node);
      return;
    }
    
    if (Array.isArray(node)) {
      for (const item of node) {
        this.collectTextNodes(item, callback);
      }
      return;
    }
    
    if (typeof node === 'object') {
      for (const [key, value] of Object.entries(node)) {
        if (key === 'a:t' && typeof value === 'string') {
          callback(value);
        } else {
          this.collectTextNodes(value, callback);
        }
      }
    }
  }

  private async extractFromCsv(buffer: Buffer): Promise<string> {
    try {
      this.logger.info('Attempting enhanced CSV extraction');
      const content = await this.extractCsvWithStructure(buffer);
      this.logger.info('CSV extraction successful', { contentLength: content.length });
      return content;
    } catch (error) {
      this.logger.error('CSV extraction failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      throw new Error(`Failed to extract text from CSV: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async extractCsvWithStructure(buffer: Buffer): Promise<string> {
      const csvContent = buffer.toString('utf-8');
      const delimiter = this.detectCsvDelimiter(csvContent);
    
    // Parse CSV with enhanced options
      const records = csvParse(csvContent, {
        columns: true,
        bom: true,
        skip_empty_lines: true,
        relax_column_count: true,
        trim: true,
        delimiter,
      cast: (value, context) => {
        if (typeof value !== 'string') return value;
        
        const trimmed = value.trim();
          if (trimmed === '') return '';
        
        // Enhanced type detection
        if (/^(true|false)$/i.test(trimmed)) {
          return trimmed.toLowerCase() === 'true';
        }
        
        // Number detection (including scientific notation)
        if (/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(trimmed)) {
          return Number(trimmed);
        }
        
        // Date detection (basic patterns)
        if (/^\d{4}-\d{2}-\d{2}/.test(trimmed) || /^\d{1,2}\/\d{1,2}\/\d{4}/.test(trimmed)) {
          const date = new Date(trimmed);
          if (!isNaN(date.getTime())) {
            return `[DATE: ${trimmed}]`;
          }
        }
        
        return trimmed;
      }
    });

    if (!Array.isArray(records) || records.length === 0) {
      return '';
    }

    // Analyze data structure
    const headers = Object.keys(records[0] as Record<string, unknown>);
    const dataTypes = this.analyzeCsvDataTypes(records, headers);
    const summary = this.generateCsvSummary(records, headers, dataTypes);
    
    // Build structured output
    let structuredText = '';
    
    // Add metadata
    structuredText += `[CSV METADATA]\n`;
    structuredText += `Rows: ${records.length}\n`;
    structuredText += `Columns: ${headers.length}\n`;
    structuredText += `Headers: ${headers.join(', ')}\n\n`;
    
    // Add data type analysis
    structuredText += `[DATA TYPES]\n`;
    for (const [header, type] of Object.entries(dataTypes)) {
      structuredText += `${header}: ${type.type} (${type.nonEmptyCount}/${records.length} non-empty)\n`;
    }
    structuredText += '\n';
    
    // Add summary statistics if applicable
    if (Object.keys(summary).length > 0) {
      structuredText += `[SUMMARY STATISTICS]\n`;
      for (const [header, stats] of Object.entries(summary)) {
        structuredText += `${header}: ${stats}\n`;
      }
      structuredText += '\n';
    }
    
    // Add sample data (first few rows)
    structuredText += `[SAMPLE DATA]\n`;
    const sampleSize = Math.min(5, records.length);
    for (let i = 0; i < sampleSize; i++) {
      const record = records[i] as Record<string, unknown>;
      structuredText += `Row ${i + 1}:\n`;
      
      for (const header of headers) {
        const value = record[header];
        const displayValue = value === null || value === undefined ? '[EMPTY]' : String(value);
        structuredText += `  ${header}: ${displayValue}\n`;
      }
      
      if (i < sampleSize - 1) structuredText += '\n';
    }
    
    // Add full data in structured format for smaller datasets
    if (records.length <= 50) {
      structuredText += '\n\n[COMPLETE DATA]\n';
      
      for (let i = 0; i < records.length; i++) {
        const record = records[i] as Record<string, unknown>;
        const parts = headers.map(header => {
          const value = record[header];
          const displayValue = value === null || value === undefined ? '' : String(value);
          return `${header}: ${displayValue}`;
        });
        
        structuredText += `${parts.join(' | ')}\n`;
      }
    } else {
      // For larger datasets, provide structured summary
      structuredText += '\n\n[DATA PREVIEW]\n';
      structuredText += `Note: Dataset contains ${records.length} rows. Showing structured summary above.\n`;
    }

    return this.normalizeWhitespace(structuredText);
  }

  private analyzeCsvDataTypes(records: any[], headers: string[]): Record<string, { type: string; nonEmptyCount: number }> {
    const analysis: Record<string, { type: string; nonEmptyCount: number }> = {};
    
    for (const header of headers) {
      const values = records.map(record => record[header]).filter(val => val !== '' && val != null);
      const nonEmptyCount = values.length;
      
      if (values.length === 0) {
        analysis[header] = { type: 'empty', nonEmptyCount: 0 };
        continue;
      }
      
      const types = {
        number: 0,
        boolean: 0,
        date: 0,
        text: 0
      };
      
      for (const value of values) {
        if (typeof value === 'number') {
          types.number++;
        } else if (typeof value === 'boolean') {
          types.boolean++;
        } else if (typeof value === 'string' && value.startsWith('[DATE:')) {
          types.date++;
        } else {
          types.text++;
        }
      }
      
      // Determine primary type
      const maxType = Object.entries(types).reduce((a, b) => 
        types[a[0] as keyof typeof types] > types[b[0] as keyof typeof types] ? a : b
      );
      analysis[header] = { 
        type: maxType[0], 
        nonEmptyCount 
      };
    }
    
    return analysis;
  }

  private generateCsvSummary(records: any[], headers: string[], dataTypes: Record<string, { type: string; nonEmptyCount: number }>): Record<string, string> {
    const summary: Record<string, string> = {};
    
    for (const header of headers) {
      const values = records.map(record => record[header]).filter(val => val !== '' && val != null);
      const typeInfo = dataTypes[header];
      
      if (typeInfo.type === 'number') {
        const numbers = values.filter(v => typeof v === 'number') as number[];
        if (numbers.length > 0) {
          const min = Math.min(...numbers);
          const max = Math.max(...numbers);
          const avg = numbers.reduce((a, b) => a + b, 0) / numbers.length;
          summary[header] = `Min: ${min}, Max: ${max}, Avg: ${avg.toFixed(2)}`;
        }
      } else if (typeInfo.type === 'text') {
        const uniqueCount = new Set(values).size;
        const avgLength = values.reduce((acc, val) => acc + String(val).length, 0) / values.length;
        summary[header] = `Unique values: ${uniqueCount}, Avg length: ${avgLength.toFixed(1)} chars`;
      } else if (typeInfo.type === 'boolean') {
        const trueCount = values.filter(v => v === true).length;
        const falseCount = values.filter(v => v === false).length;
        summary[header] = `True: ${trueCount}, False: ${falseCount}`;
      }
    }
    
    return summary;
  }

  private async saveDocumentMetadata(documentId: string, file: Express.Multer.File): Promise<Document> {
    const client = await pool.connect();
    
    try {
      const fileType = this.getFileType(file.originalname);
      
      const result = await client.query(
        `INSERT INTO documents (id, filename, original_name, file_type, file_size, metadata)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          documentId,
          file.filename || file.originalname,
          file.originalname,
          fileType,
          file.size,
          JSON.stringify({ mimetype: file.mimetype })
        ]
      );
      
      return result.rows[0] as Document;
    } finally {
      client.release();
    }
  }

  private async processChunks(
    documentId: string, 
    chunks: string[], 
    filename: string, 
    fileType: string
  ): Promise<DocumentChunk[]> {
    const processedChunks: DocumentChunk[] = [];
    
    for (let i = 0; i < chunks.length; i++) {
      const chunkId = uuidv4();
      const content = chunks[i]!.trim();
      
      if (content.length === 0) continue;
      
      // Save chunk to database
      const chunk = await this.saveChunk(documentId, chunkId, i, content);
      processedChunks.push(chunk);
    }
    
    return processedChunks;
  }

  private async saveChunk(
    documentId: string,
    chunkId: string,
    chunkIndex: number,
    content: string
  ): Promise<DocumentChunk> {
    const client = await pool.connect();
    
    try {
      const result = await client.query(
        `INSERT INTO document_chunks (id, document_id, chunk_index, content, metadata)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
          chunkId,
          documentId,
          chunkIndex,
          content,
          JSON.stringify({})
        ]
      );
      
      return result.rows[0] as DocumentChunk;
    } finally {
      client.release();
    }
  }

  private async markDocumentProcessed(
    documentId: string, 
    chunkCount: number, 
    contentPreview: string
  ): Promise<void> {
    const client = await pool.connect();
    
    try {
      await client.query(
        `UPDATE documents 
         SET processed = true, chunk_count = $2, content_preview = $3
         WHERE id = $1`,
        [documentId, chunkCount, contentPreview]
      );
    } finally {
      client.release();
    }
  }

  private async cleanupFailedDocument(documentId: string): Promise<void> {
    const client = await pool.connect();
    
    try {
      await client.query('DELETE FROM document_chunks WHERE document_id = $1', [documentId]);
      await client.query('DELETE FROM documents WHERE id = $1', [documentId]);
    } finally {
      client.release();
    }
  }

  private getFileType(filename: string): SupportedFileType {
    const extension = path.extname(filename).toLowerCase();
    
    switch (extension) {
      case '.pdf':
        return 'pdf';
      case '.docx':
        return 'docx';
      case '.pptx':
        return 'pptx';
      case '.csv':
        return 'csv';
      case '.txt':
        return 'txt';
      default:
        throw new Error(`Unsupported file type: ${extension}`);
    }
  }

  private normalizeWhitespace(text: string): string {
    return (text || '')
      .replace(/\r\n/g, '\n')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  private detectCsvDelimiter(sample: string): string {
    try {
      const lines = sample.split(/\r?\n/).slice(0, 5);
      const candidates = [',', ';', '\t', '|'];
      let best = ',';
      let bestScore = -Infinity;
      for (const delim of candidates) {
        const counts = lines.map((l) => (l.match(new RegExp('\\' + delim, 'g')) || []).length);
        const avg = counts.length ? counts.reduce((a, b) => a + b, 0) / counts.length : 0;
        const variance = counts.length
          ? counts.reduce((a, c) => a + Math.pow(c - avg, 2), 0) / counts.length
          : 0;
        const score = avg - variance; // prefer consistent, higher counts
        if (score > bestScore) {
          bestScore = score;
          best = delim;
        }
      }
      return best;
    } catch {
      return ',';
    }
  }

  async getDocuments(): Promise<Document[]> {
    const client = await pool.connect();
    
    try {
      const result = await client.query(
        'SELECT * FROM documents ORDER BY upload_date DESC'
      );
      
      // Map database snake_case fields to camelCase for TypeScript interface
      return result.rows.map(row => ({
        id: row.id,
        filename: row.filename,
        originalName: row.original_name,
        fileType: row.file_type,
        fileSize: row.file_size,
        uploadDate: row.upload_date,
        processed: row.processed,
        chunkCount: row.chunk_count,
        contentPreview: row.content_preview,
        metadata: row.metadata
      }));
    } finally {
      client.release();
    }
  }

  async getDocument(documentId: string): Promise<Document | null> {
    const client = await pool.connect();
    
    try {
      const result = await client.query(
        'SELECT * FROM documents WHERE id = $1',
        [documentId]
      );
      
      if (result.rows.length === 0) {
        return null;
      }
      
      const row = result.rows[0];
      // Map database snake_case fields to camelCase for TypeScript interface
      return {
        id: row.id,
        filename: row.filename,
        originalName: row.original_name,
        fileType: row.file_type,
        fileSize: row.file_size,
        uploadDate: row.upload_date,
        processed: row.processed,
        chunkCount: row.chunk_count,
        contentPreview: row.content_preview,
        metadata: row.metadata
      };
    } finally {
      client.release();
    }
  }

  async deleteDocument(documentId: string): Promise<boolean> {
    const client = await pool.connect();
    
    try {
      // Delete chunks first (foreign key constraint)
      await client.query('DELETE FROM document_chunks WHERE document_id = $1', [documentId]);
      
      // Delete document
      const result = await client.query('DELETE FROM documents WHERE id = $1', [documentId]);
      
      return (result.rowCount ?? 0) > 0;
    } finally {
      client.release();
    }
  }
}
