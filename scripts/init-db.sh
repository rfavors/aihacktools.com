#!/bin/bash
# Database initialization script for Docker containers
# This script runs database migrations and seeds initial data

set -e

echo "🚀 AI HackTools Database Initialization"
echo "======================================"

# Wait for database to be ready
echo "⏳ Waiting for database to be ready..."
until node -e "const { Pool } = require('pg'); const pool = new Pool({ connectionString: process.env.DATABASE_URL }); pool.query('SELECT 1', (err) => { if (err) { console.error('Database not ready:', err.message); process.exit(1); } else { console.log('Database is ready!'); pool.end(); process.exit(0); } });"; do
  echo "Database is unavailable - sleeping"
  sleep 2
done

echo "✅ Database is ready!"

# Check if database is already initialized
echo "🔍 Checking if database is already initialized..."
if node -e "const { Pool } = require('pg'); const pool = new Pool({ connectionString: process.env.DATABASE_URL }); pool.query('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = \'public\' AND table_name = \'users\'', (err, res) => { if (err) { console.error('Error checking tables:', err.message); process.exit(1); } else { const tableExists = parseInt(res.rows[0].count) > 0; console.log('Tables exist:', tableExists); process.exit(tableExists ? 0 : 1); } });"; then
  echo "✅ Database already initialized, skipping setup"
else
  echo "🔧 Database not initialized, running setup..."
  
  # Run database setup
  if npm run db:setup; then
    echo "✅ Database setup completed successfully!"
  else
    echo "❌ Database setup failed!"
    exit 1
  fi
fi

echo "🎉 Database initialization complete!"
echo "Default admin credentials:"
echo "  Username: admin"
echo "  Email: admin@aihacktools.com"
echo "  Password: admin123"
echo "⚠️  Please change the admin password immediately!"
echo "======================================"