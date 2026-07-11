import pg from 'pg';
const { Pool } = pg;

const pool = new Pool({
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME,
  ssl: {
    rejectUnauthorized: false
  },
  family: 4
});

pool.on('error', (err) => {
  console.error('❌ Error de conexión PostgreSQL:', err.message);
});

export default pool;
