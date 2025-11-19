'use client';

import { useState } from 'react';
import { MessageSquare, FileText, BarChart3 } from 'lucide-react';
import { ChatInterface } from '@/components/chat/ChatInterface';
import { DocumentUpload } from '@/components/documents/DocumentUpload';
import { DocumentList } from '@/components/documents/DocumentList';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type TabType = 'chat' | 'documents' | 'stats';

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabType>('chat');
  const [sessionId, setSessionId] = useState<string>();
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const handleUploadComplete = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'chat':
        return (
          <div className="h-[600px] border rounded-lg">
            <ChatInterface 
              sessionId={sessionId} 
              onSessionChange={setSessionId}
            />
          </div>
        );
      
      case 'documents':
        return (
          <div className="space-y-6">
            <DocumentUpload onUploadComplete={handleUploadComplete} />
            <DocumentList refreshTrigger={refreshTrigger} />
          </div>
        );
      
      case 'stats':
        return (
          <Card>
            <CardHeader>
              <CardTitle>System Statistics</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">
                Statistics and analytics will be displayed here.
              </p>
            </CardContent>
          </Card>
        );
      
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold">RAG Chatbot</h1>
              <p className="text-muted-foreground">
                Upload documents and chat with your knowledge base
              </p>
            </div>
            
            {/* Tab Navigation */}
            <nav className="flex space-x-2">
              <Button
                variant={activeTab === 'chat' ? 'default' : 'outline'}
                onClick={() => setActiveTab('chat')}
                className="flex items-center gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                Chat
              </Button>
              <Button
                variant={activeTab === 'documents' ? 'default' : 'outline'}
                onClick={() => setActiveTab('documents')}
                className="flex items-center gap-2"
              >
                <FileText className="w-4 h-4" />
                Documents
              </Button>
              <Button
                variant={activeTab === 'stats' ? 'default' : 'outline'}
                onClick={() => setActiveTab('stats')}
                className="flex items-center gap-2"
              >
                <BarChart3 className="w-4 h-4" />
                Stats
              </Button>
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-6">
        {renderTabContent()}
      </main>

      {/* Quick Start Instructions */}
      {activeTab === 'chat' && (
        <div className="container mx-auto px-4 pb-6">
          <Card className="mt-6">
            <CardContent className="pt-6">
              <h3 className="font-semibold mb-2">Quick Start:</h3>
              <ol className="list-decimal list-inside space-y-1 text-sm text-muted-foreground">
                <li>Go to the Documents tab and upload PDF, DOCX, PPTX, CSV, or TXT files</li>
                <li>Wait for documents to be processed (vectorized)</li>
                <li>Return to Chat tab and ask questions about your documents</li>
                <li>The AI will search your documents and provide contextual answers</li>
              </ol>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}