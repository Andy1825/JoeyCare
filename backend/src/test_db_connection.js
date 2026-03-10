import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// load backend/.env
dotenv.config({ path: path.join(__dirname, '..', '.env') });

async function test() {
  try {
    const pool = mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1',
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
      waitForConnections: true,
      connectionLimit: 5,
    });

    const [rows] = await pool.query('SELECT 1 + 1 AS solution');
    console.log('DB connection OK — query result:', rows);
    await pool.end();
    process.exit(0);
  } catch (err) {
    console.error('DB connection failed:', err.message);
    console.error(err);
    process.exit(1);
  }
}

test();
