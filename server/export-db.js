import mysql from 'mysql2/promise';
import fs from 'fs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3306'),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'oudom-top-up',
});

async function exportDatabase() {
  console.log('Starting database export for:', process.env.DB_NAME);
  try {
    const [tables] = await pool.query('SHOW TABLES');
    let sqlOutput = '-- Database Export\\nSET FOREIGN_KEY_CHECKS=0;\\n\\n';

    for (const row of tables) {
      const tableName = Object.values(row)[0];
      console.log(`Exporting table: ${tableName}`);
      
      // Structure
      const [createTable] = await pool.query(`SHOW CREATE TABLE \`${tableName}\``);
      sqlOutput += `-- Table structure for ${tableName}\\n`;
      sqlOutput += `DROP TABLE IF EXISTS \`${tableName}\`;\\n`;
      sqlOutput += createTable[0]['Create Table'] + ';\\n\\n';

      // Data
      const [dataRows] = await pool.query(`SELECT * FROM \`${tableName}\``);
      if (dataRows.length > 0) {
        sqlOutput += `-- Data for ${tableName}\\n`;
        const keys = Object.keys(dataRows[0]).map(k => `\`${k}\``).join(', ');
        
        for (const dataRow of dataRows) {
          const values = Object.values(dataRow).map(v => {
            if (v === null) return 'NULL';
            if (typeof v === 'boolean') return v ? '1' : '0';
            if (v instanceof Date) return `"${v.toISOString().slice(0, 19).replace('T', ' ')}"`;
            if (typeof v === 'number') return v;
            return pool.escape(v); // Escape strings properly
          }).join(', ');
          
          sqlOutput += `INSERT INTO \`${tableName}\` (${keys}) VALUES (${values});\\n`;
        }
        sqlOutput += '\\n';
      }
    }

    sqlOutput += 'SET FOREIGN_KEY_CHECKS=1;\\n';
    
    const outputPath = path.join(process.cwd(), 'database-export.sql');
    fs.writeFileSync(outputPath, sqlOutput);
    console.log(`✅ Export complete! Saved to ${outputPath}`);
    
  } catch (err) {
    console.error('Export failed:', err);
  } finally {
    await pool.end();
    process.exit(0);
  }
}

exportDatabase();
