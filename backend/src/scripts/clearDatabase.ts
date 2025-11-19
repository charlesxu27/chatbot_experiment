import { pool, initializeDatabase } from '../config/database';

async function main() {
  const client = await pool.connect();
  try {
    // Drop existing tables in the public schema
    await client.query('DROP TABLE IF EXISTS chat_messages CASCADE;');
    await client.query('DROP TABLE IF EXISTS chat_sessions CASCADE;');
    await client.query('DROP TABLE IF EXISTS document_chunks CASCADE;');
    await client.query('DROP TABLE IF EXISTS documents CASCADE;');
    console.log('✅ Dropped all tables in public schema');
  } catch (error) {
    console.error('❌ Error clearing database:', error);
  } finally {
    client.release();
  }

  try {
    // Reinitialize the database schema for a clean start
    await initializeDatabase();
    console.log('✅ Reinitialized database schema');
  } catch (error) {
    console.error('❌ Error reinitializing database:', error);
  }
}

main().catch((err) => {
  console.error('Unhandled error in clearDatabase script:', err);
  process.exit(1);
});


