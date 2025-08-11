#!/usr/bin/env node

/**
 * Database Setup Script
 * Runs all migrations and sets up the PostgreSQL database for AI HackTools
 */

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config();

// Database configuration
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'aihacktools',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'password'
};

// Colors for console output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m'
};

function log(message, color = 'reset') {
    console.log(`${colors[color]}${message}${colors.reset}`);
}

function logError(message) {
    log(`❌ ${message}`, 'red');
}

function logSuccess(message) {
    log(`✅ ${message}`, 'green');
}

function logInfo(message) {
    log(`ℹ️  ${message}`, 'blue');
}

function logWarning(message) {
    log(`⚠️  ${message}`, 'yellow');
}

async function checkDatabaseConnection() {
    const client = new Client(dbConfig);
    
    try {
        await client.connect();
        logSuccess('Database connection successful');
        await client.end();
        return true;
    } catch (error) {
        logError(`Database connection failed: ${error.message}`);
        return false;
    }
}

async function createDatabase() {
    // Connect without specifying database to create it
    const adminConfig = { ...dbConfig };
    delete adminConfig.database;
    
    const client = new Client(adminConfig);
    
    try {
        await client.connect();
        
        // Check if database exists
        const result = await client.query(
            'SELECT 1 FROM pg_database WHERE datname = $1',
            [dbConfig.database]
        );
        
        if (result.rows.length === 0) {
            logInfo(`Creating database: ${dbConfig.database}`);
            await client.query(`CREATE DATABASE "${dbConfig.database}"`);
            logSuccess(`Database '${dbConfig.database}' created successfully`);
        } else {
            logInfo(`Database '${dbConfig.database}' already exists`);
        }
        
        await client.end();
        return true;
    } catch (error) {
        logError(`Failed to create database: ${error.message}`);
        await client.end();
        return false;
    }
}

async function runMigrations() {
    const client = new Client(dbConfig);
    const migrationsDir = path.join(__dirname, '..', 'migrations');
    
    try {
        await client.connect();
        
        // Create migrations tracking table
        await client.query(`
            CREATE TABLE IF NOT EXISTS migrations (
                id SERIAL PRIMARY KEY,
                filename VARCHAR(255) UNIQUE NOT NULL,
                executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        
        // Get list of migration files
        const migrationFiles = fs.readdirSync(migrationsDir)
            .filter(file => file.endsWith('.sql'))
            .sort();
        
        if (migrationFiles.length === 0) {
            logWarning('No migration files found');
            return true;
        }
        
        logInfo(`Found ${migrationFiles.length} migration files`);
        
        // Check which migrations have already been run
        const executedResult = await client.query(
            'SELECT filename FROM migrations ORDER BY filename'
        );
        const executedMigrations = executedResult.rows.map(row => row.filename);
        
        // Run pending migrations
        for (const filename of migrationFiles) {
            if (executedMigrations.includes(filename)) {
                logInfo(`Skipping already executed migration: ${filename}`);
                continue;
            }
            
            logInfo(`Running migration: ${filename}`);
            
            try {
                const migrationPath = path.join(migrationsDir, filename);
                const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
                
                // Begin transaction
                await client.query('BEGIN');
                
                // Execute migration
                await client.query(migrationSQL);
                
                // Record migration as executed
                await client.query(
                    'INSERT INTO migrations (filename) VALUES ($1)',
                    [filename]
                );
                
                // Commit transaction
                await client.query('COMMIT');
                
                logSuccess(`Migration completed: ${filename}`);
            } catch (error) {
                // Rollback transaction on error
                await client.query('ROLLBACK');
                logError(`Migration failed: ${filename} - ${error.message}`);
                throw error;
            }
        }
        
        await client.end();
        return true;
    } catch (error) {
        logError(`Migration process failed: ${error.message}`);
        await client.end();
        return false;
    }
}

async function seedDatabase() {
    const client = new Client(dbConfig);
    
    try {
        await client.connect();
        
        logInfo('Seeding database with initial data...');
        
        // Check if admin user already exists
        const adminResult = await client.query(
            'SELECT id FROM users WHERE username = $1',
            ['admin']
        );
        
        if (adminResult.rows.length === 0) {
            logWarning('Admin user not found. Please check the user migration.');
        } else {
            logSuccess('Admin user exists');
        }
        
        // Check if plans exist
        const plansResult = await client.query('SELECT COUNT(*) as count FROM plans');
        const planCount = parseInt(plansResult.rows[0].count);
        
        if (planCount === 0) {
            logWarning('No subscription plans found. Please check the plans migration.');
        } else {
            logSuccess(`Found ${planCount} subscription plans`);
        }
        
        await client.end();
        return true;
    } catch (error) {
        logError(`Database seeding failed: ${error.message}`);
        await client.end();
        return false;
    }
}

async function showDatabaseInfo() {
    const client = new Client(dbConfig);
    
    try {
        await client.connect();
        
        log('\n' + '='.repeat(50), 'cyan');
        log('DATABASE SETUP COMPLETE', 'cyan');
        log('='.repeat(50), 'cyan');
        
        // Show table counts
        const tables = [
            'users', 'profiles', 'content', 'community_posts', 'comments',
            'reactions', 'uploads', 'plans', 'subscriptions', 'search_index',
            'flags', 'automation_jobs'
        ];
        
        log('\nTable Summary:', 'bright');
        for (const table of tables) {
            try {
                const result = await client.query(`SELECT COUNT(*) as count FROM ${table}`);
                const count = result.rows[0].count;
                log(`  ${table}: ${count} records`, 'green');
            } catch (error) {
                log(`  ${table}: Error - ${error.message}`, 'red');
            }
        }
        
        log('\nDefault Admin Credentials:', 'bright');
        log('  Username: admin', 'yellow');
        log('  Email: admin@aihacktools.com', 'yellow');
        log('  Password: admin123', 'yellow');
        log('  ⚠️  CHANGE THE DEFAULT PASSWORD IN PRODUCTION!', 'red');
        
        log('\nNext Steps:', 'bright');
        log('  1. Update your .env file with the correct database credentials', 'blue');
        log('  2. Change the default admin password', 'blue');
        log('  3. Configure Stripe keys for payment processing', 'blue');
        log('  4. Set up OpenAI API key for AI features', 'blue');
        log('  5. Run: npm run dev', 'blue');
        
        await client.end();
    } catch (error) {
        logError(`Failed to show database info: ${error.message}`);
        await client.end();
    }
}

async function main() {
    log('🚀 AI HackTools Database Setup', 'cyan');
    log('================================\n', 'cyan');
    
    // Check if required environment variables are set
    if (!process.env.DB_HOST || !process.env.DB_NAME || !process.env.DB_USER) {
        logWarning('Database environment variables not fully configured.');
        logInfo('Using default values. Make sure to update your .env file.');
    }
    
    try {
        // Step 1: Create database if it doesn't exist
        logInfo('Step 1: Creating database...');
        const dbCreated = await createDatabase();
        if (!dbCreated) {
            process.exit(1);
        }
        
        // Step 2: Check database connection
        logInfo('\nStep 2: Testing database connection...');
        const connected = await checkDatabaseConnection();
        if (!connected) {
            process.exit(1);
        }
        
        // Step 3: Run migrations
        logInfo('\nStep 3: Running database migrations...');
        const migrationsSuccess = await runMigrations();
        if (!migrationsSuccess) {
            process.exit(1);
        }
        
        // Step 4: Seed database
        logInfo('\nStep 4: Seeding database...');
        const seedingSuccess = await seedDatabase();
        if (!seedingSuccess) {
            process.exit(1);
        }
        
        // Step 5: Show summary
        await showDatabaseInfo();
        
        logSuccess('\n🎉 Database setup completed successfully!');
        
    } catch (error) {
        logError(`\n💥 Database setup failed: ${error.message}`);
        process.exit(1);
    }
}

// Run the setup if this script is executed directly
if (require.main === module) {
    main();
}

module.exports = {
    checkDatabaseConnection,
    createDatabase,
    runMigrations,
    seedDatabase
};