import { z } from 'zod';

// Document upload validation
export const uploadSchema = z.object({
  file: z.object({
    originalname: z.string(),
    mimetype: z.string(),
    size: z.number().max(50 * 1024 * 1024), // 50MB
  }),
  metadata: z.record(z.any()).optional(),
});

// Chat request validation
export const chatRequestSchema = z.object({
  message: z.string().min(1).max(10000),
  sessionId: z.string().uuid().optional(),
  contextWindow: z.number().min(1).max(20).optional(),
});

// Search request validation
export const searchRequestSchema = z.object({
  query: z.string().min(1).max(1000),
  limit: z.number().min(1).max(50).optional(),
  filter: z.record(z.any()).optional(),
});

// Environment validation
export const envSchema = z.object({
  PORT: z.string().transform(Number).default('3001'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  OPENAI_API_KEY: z.string().min(1),
  PINECONE_API_KEY: z.string().min(1),
  PINECONE_INDEX_NAME: z.string().min(1),
  DATABASE_URL: z.string().min(1).optional(),
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.string().transform(Number).default('5432'),
  DB_NAME: z.string().default('rag_chatbot'),
  DB_USER: z.string().default('postgres'),
  DB_PASSWORD: z.string().default(''),
  EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  EMBEDDING_DIMENSIONS: z.string().transform(Number).default('1536'),
  CHAT_MODEL: z.string().default('gpt-4'),
  MAX_TOKENS: z.string().transform(Number).default('2000'),
  TEMPERATURE: z.string().transform(Number).default('0.7'),
  CHUNK_SIZE: z.string().transform(Number).default('1000'),
  CHUNK_OVERLAP: z.string().transform(Number).default('200'),
});

export function validateEnv() {
  try {
    return envSchema.parse(process.env);
  } catch (error) {
    console.error('❌ Environment validation failed:');
    if (error instanceof z.ZodError) {
      error.errors.forEach(err => {
        console.error(`  - ${err.path.join('.')}: ${err.message}`);
      });
    }
    process.exit(1);
  }
}
