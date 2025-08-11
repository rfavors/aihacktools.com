#!/usr/bin/env node

/**
 * Database Reset Script
 * Drops and recreates the database for development purposes
 * WARNING: This will delete all data!
 */

const { Client } = require('pg');
const readline = require('readline');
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

function askQuestion(question) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
    
    return new Promise((resolve) => {
        rl.question(question, (answer) => {
            rl.close();
            resolve(answer);
        });
    });
}

async function confirmReset() {
    log('🚨 DATABASE RESET WARNING', 'red');
    log('='.repeat(50), 'red');
    log('This will PERMANENTLY DELETE all data in the database!', 'red');
    log('This action cannot be undone.', 'red');
    log('='.repeat(50), 'red');
    
    const answer1 = await askQuestion('\nAre you sure you want to reset the database? (yes/no): ');
    
    if (answer1.toLowerCase() !== 'yes') {
        log('Database reset cancelled.', 'yellow');
        return false;
    }
    
    const answer2 = await askQuestion('\nType "DELETE ALL DATA" to confirm: ');
    
    if (answer2 !== 'DELETE ALL DATA') {
        log('Database reset cancelled. Confirmation text did not match.', 'yellow');
        return false;
    }
    
    return true;
}

async function dropDatabase() {
    // Connect without specifying database to drop it
    const adminConfig = { ...dbConfig };
    delete adminConfig.database;
    
    const client = new Client(adminConfig);
    
    try {
        await client.connect();
        
        // Terminate all connections to the database
        logInfo('Terminating existing connections...');
        await client.query(`
            SELECT pg_terminate_backend(pid)
            FROM pg_stat_activity
            WHERE datname = $1 AND pid <> pg_backend_pid()
        `, [dbConfig.database]);
        
        // Drop the database
        logInfo(`Dropping database: ${dbConfig.database}`);
        await client.query(`DROP DATABASE IF EXISTS "${dbConfig.database}"`);
        
        logSuccess(`Database '${dbConfig.database}' dropped successfully`);
        
        await client.end();
        return true;
    } catch (error) {
        logError(`Failed to drop database: ${error.message}`);
        await client.end();
        return false;
    }
}

async function recreateDatabase() {
    // Connect without specifying database to create it
    const adminConfig = { ...dbConfig };
    delete adminConfig.database;
    
    const client = new Client(adminConfig);
    
    try {
        await client.connect();
        
        logInfo(`Creating database: ${dbConfig.database}`);
        await client.query(`CREATE DATABASE "${dbConfig.database}"`);
        
        logSuccess(`Database '${dbConfig.database}' created successfully`);
        
        await client.end();
        return true;
    } catch (error) {
        logError(`Failed to create database: ${error.message}`);
        await client.end();
        return false;
    }
}

async function main() {
    log('🔄 AI HackTools Database Reset', 'cyan');
    log('===============================\n', 'cyan');
    
    // Check if we're in production
    if (process.env.NODE_ENV === 'production') {
        logError('Database reset is not allowed in production environment!');
        process.exit(1);
    }
    
    try {
        // Confirm the reset
        const confirmed = await confirmReset();
        if (!confirmed) {
            process.exit(0);
        }
        
        log('\n🔥 Starting database reset...', 'yellow');
        
        // Step 1: Drop the database
        logInfo('Step 1: Dropping existing database...');
        const dropped = await dropDatabase();
        if (!dropped) {
            process.exit(1);
        }
        
        // Step 2: Recreate the database
        logInfo('\nStep 2: Recreating database...');
        const created = await recreateDatabase();
        if (!created) {
            process.exit(1);
        }
        
        logSuccess('\n✨ Database reset completed successfully!');
        logInfo('\nNext steps:');
        logInfo('  1. Run: npm run db:setup');
        logInfo('  2. Or run: node scripts/setup-database.js');
        
    } catch (error) {
        logError(`\n💥 Database reset failed: ${error.message}`);
        process.exit(1);
    }
}

// Run the reset if this script is executed directly
if (require.main === module) {
    main();
}

module.exports = {
    dropDatabase,
    recreateDatabase
};