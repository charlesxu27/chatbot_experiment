'use client';

import { useState, useEffect } from 'react';
import { FileText, Trash2, Download, Eye, CheckCircle, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn, formatFileSize, formatDate, truncateText } from '@/lib/utils';
import { Document } from '@/types';

interface DocumentListProps {
  refreshTrigger?: number;
  onDocumentSelect?: (document: Document) => void;
}

export function DocumentList({ refreshTrigger, onDocumentSelect }: DocumentListProps) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/documents');
      if (!response.ok) throw new Error('Failed to fetch documents');
      const data = await response.json();
      setDocuments(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [refreshTrigger]);

  const deleteDocument = async (id: string) => {
    if (!confirm('Are you sure you want to delete this document?')) return;

    try {
      const response = await fetch(`/api/documents/${id}`, {
        method: 'DELETE',
      });
      
      if (!response.ok) throw new Error('Failed to delete document');
      
      setDocuments(prev => prev.filter(doc => doc.id !== id));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete document');
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <div className="text-center">
            <p className="text-destructive mb-2">{error}</p>
            <Button onClick={fetchDocuments} variant="outline" size="sm">
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-base">
          Documents ({documents.length})
        </CardTitle>
        <Button onClick={fetchDocuments} variant="outline" size="sm">
          Refresh
        </Button>
      </CardHeader>
      <CardContent>
        {documents.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>No documents uploaded yet</p>
            <p className="text-sm">Upload some documents to start chatting</p>
          </div>
        ) : (
          <div className="space-y-3">
            {documents.map((document) => (
              <DocumentItem
                key={document.id}
                document={document}
                onDelete={() => deleteDocument(document.id)}
                onSelect={() => onDocumentSelect?.(document)}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface DocumentItemProps {
  document: Document;
  onDelete: () => void;
  onSelect: () => void;
}

function DocumentItem({ document, onDelete, onSelect }: DocumentItemProps) {
  const getFileTypeColor = (fileType: string | undefined | null) => {
    if (!fileType) {
      return 'text-muted-foreground';
    }
    
    switch (fileType.toLowerCase()) {
      case 'pdf':
        return 'text-red-500';
      case 'docx':
        return 'text-blue-500';
      case 'pptx':
        return 'text-orange-500';
      case 'csv':
        return 'text-green-500';
      case 'txt':
        return 'text-gray-500';
      default:
        return 'text-muted-foreground';
    }
  };

  const getStatusIcon = () => {
    if (document.processed) {
      return <CheckCircle className="w-4 h-4 text-green-500" />;
    } else {
      return <Clock className="w-4 h-4 text-yellow-500 animate-pulse" />;
    }
  };

  return (
    <div className="border rounded-lg p-3 hover:bg-muted/50 transition-colors">
      <div className="flex items-start gap-3">
        <FileText className={cn("w-5 h-5 mt-0.5", getFileTypeColor(document.fileType))} />
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="font-medium truncate cursor-pointer hover:text-primary" onClick={onSelect}>
              {document.originalName}
            </h4>
            {getStatusIcon()}
          </div>
          
          <div className="flex items-center gap-4 text-xs text-muted-foreground mb-2">
            <span className="uppercase font-medium">{document.fileType || 'Unknown'}</span>
            <span>{formatFileSize(document.fileSize)}</span>
            <span>{formatDate(document.uploadDate)}</span>
            {document.chunkCount > 0 && (
              <span>{document.chunkCount} chunks</span>
            )}
          </div>
          
          {document.contentPreview && (
            <p className="text-xs text-muted-foreground line-clamp-2">
              {truncateText(document.contentPreview, 150)}
            </p>
          )}
        </div>
        
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={onSelect}
            className="h-8 w-8 p-0"
          >
            <Eye className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onDelete}
            className="h-8 w-8 p-0 text-destructive hover:text-destructive"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>
      
      {!document.processed && (
        <div className="mt-2 text-xs text-yellow-600 bg-yellow-50 px-2 py-1 rounded">
          Processing... The document will be available for search once processing is complete.
        </div>
      )}
    </div>
  );
}
