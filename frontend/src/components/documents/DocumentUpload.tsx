'use client';

import { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, File, CheckCircle, XCircle, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { cn, formatFileSize } from '@/lib/utils';
import { UploadProgress } from '@/types';

interface DocumentUploadProps {
  onUploadComplete?: (documentId: string) => void;
  onUploadStart?: () => void;
}

export function DocumentUpload({ onUploadComplete, onUploadStart }: DocumentUploadProps) {
  const [uploads, setUploads] = useState<UploadProgress[]>([]);
  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    onUploadStart?.();

    const newUploads: UploadProgress[] = acceptedFiles.map(file => ({
      file,
      progress: 0,
      status: 'uploading' as const,
    }));

    setUploads(prev => [...prev, ...newUploads]);

    // Upload files one by one
    for (let i = 0; i < acceptedFiles.length; i++) {
      const file = acceptedFiles[i]!;
      const uploadIndex = uploads.length + i;

      try {
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch('/api/documents/upload', {
          method: 'POST',
          body: formData,
        });

        if (!response.ok) {
          throw new Error(`Upload failed: ${response.statusText}`);
        }

        const result = await response.json();

        setUploads(prev => prev.map((upload, index) => 
          index === uploadIndex
            ? { 
                ...upload, 
                progress: 100, 
                status: 'processing' as const,
                documentId: result.documentId 
              }
            : upload
        ));

        // Simulate processing delay
        setTimeout(() => {
          setUploads(prev => prev.map((upload, index) => 
            index === uploadIndex
              ? { ...upload, status: 'completed' as const }
              : upload
          ));
          onUploadComplete?.(result.documentId);
        }, 2000);

      } catch (error) {
        setUploads(prev => prev.map((upload, index) => 
          index === uploadIndex
            ? { 
                ...upload, 
                status: 'error' as const, 
                error: error instanceof Error ? error.message : 'Upload failed' 
              }
            : upload
        ));
      }
    }
  }, [uploads, onUploadComplete, onUploadStart]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
      'text/csv': ['.csv'],
      'text/plain': ['.txt'],
    },
    maxSize: 50 * 1024 * 1024, // 50MB
  });

  const clearCompleted = () => {
    setUploads(prev => prev.filter(upload => upload.status !== 'completed'));
  };

  const clearAll = () => {
    setUploads([]);
  };

  return (
    <div className="space-y-4">
      {/* Upload Area */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="w-5 h-5" />
            Upload Documents
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div
            {...getRootProps()}
            className={cn(
              "border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer",
              isDragActive
                ? "border-primary bg-primary/5"
                : "border-muted-foreground/25 hover:border-primary/50"
            )}
          >
            <input {...getInputProps()} />
            <Upload className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
            {isDragActive ? (
              <p className="text-lg">Drop files here...</p>
            ) : (
              <div>
                <p className="text-lg mb-2">
                  Drag & drop files here, or <span className="text-primary">browse</span>
                </p>
                <p className="text-sm text-muted-foreground">
                  Supports PDF, DOCX, PPTX, CSV, TXT (max 50MB each)
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Upload Progress */}
      {uploads.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-base">Upload Progress</CardTitle>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={clearCompleted}>
                Clear Completed
              </Button>
              <Button variant="outline" size="sm" onClick={clearAll}>
                Clear All
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {uploads.map((upload, index) => (
              <UploadItem key={`${upload.file.name}-${index}`} upload={upload} />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

interface UploadItemProps {
  upload: UploadProgress;
}

function UploadItem({ upload }: UploadItemProps) {
  const getStatusIcon = () => {
    switch (upload.status) {
      case 'uploading':
      case 'processing':
        return <Clock className="w-4 h-4 text-blue-500 animate-spin" />;
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'error':
        return <XCircle className="w-4 h-4 text-red-500" />;
      default:
        return <File className="w-4 h-4" />;
    }
  };

  const getStatusText = () => {
    switch (upload.status) {
      case 'uploading':
        return 'Uploading...';
      case 'processing':
        return 'Processing...';
      case 'completed':
        return 'Completed';
      case 'error':
        return upload.error || 'Error';
      default:
        return '';
    }
  };

  const getProgress = () => {
    if (upload.status === 'uploading') return upload.progress;
    if (upload.status === 'processing') return 100;
    if (upload.status === 'completed') return 100;
    return 0;
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        {getStatusIcon()}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium truncate">{upload.file.name}</p>
            <span className="text-xs text-muted-foreground">
              {formatFileSize(upload.file.size)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{getStatusText()}</p>
        </div>
      </div>
      
      {(upload.status === 'uploading' || upload.status === 'processing') && (
        <Progress value={getProgress()} className="h-2" />
      )}
      
      {upload.status === 'error' && upload.error && (
        <p className="text-xs text-red-500 mt-1">{upload.error}</p>
      )}
    </div>
  );
}
