import { streamText } from 'ai';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3001';

export async function POST(req: Request) {
  try {
    const { messages, sessionId, contextWindow } = await req.json();
    
    // Get the last message (user's question)
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || lastMessage.role !== 'user') {
      return new Response('Invalid message format', { status: 400 });
    }

    // Forward request to backend
    const response = await fetch(`${BACKEND_URL}/api/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: lastMessage.content,
        sessionId,
        contextWindow: contextWindow || 5,
      }),
    });

    if (!response.ok) {
      throw new Error(`Backend request failed: ${response.statusText}`);
    }

    // Create a transform stream to handle the SSE format from backend
    const transformStream = new TransformStream({
      transform(chunk, controller) {
        const text = new TextDecoder().decode(chunk);
        const lines = text.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              
              if (data.type === 'token') {
                // Forward the token
                controller.enqueue(new TextEncoder().encode(data.content));
              } else if (data.type === 'complete') {
                // Store the final response metadata but don't forward
                // The UI will handle this through the onFinish callback
              } else if (data.type === 'error') {
                controller.error(new Error(data.error));
              }
            } catch (e) {
              // Skip invalid JSON lines
            }
          }
        }
      },
    });

    const stream = response.body?.pipeThrough(transformStream);
    
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
      },
    });
  } catch (error) {
    console.error('Chat API error:', error);
    return new Response('Internal server error', { status: 500 });
  }
}
