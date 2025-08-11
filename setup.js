#!/usr/bin/env node

/**
 * AI HackTools Development Setup Script
 * 
 * This script helps set up the development environment for AI HackTools
 * by checking prerequisites, creating necessary directories, and providing
 * helpful setup instructions.
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

class SetupManager {
  constructor() {
    this.projectRoot = process.cwd();
    this.requiredDirs = [
      'logs',
      'uploads',
      'temp',
      'backups'
    ];
    this.envFile = path.join(this.projectRoot, '.env');
    this.envExampleFile = path.join(this.projectRoot, '.env.example');
  }

  log(message, type = 'info') {
    const colors = {
      info: '\x1b[36m',    // Cyan
      success: '\x1b[32m', // Green
      warning: '\x1b[33m', // Yellow
      error: '\x1b[31m',   // Red
      reset: '\x1b[0m'     // Reset
    };
    
    console.log(`${colors[type]}[${type.toUpperCase()}]${colors.reset} ${message}`);
  }

  checkNodeVersion() {
    this.log('Checking Node.js version...');
    try {
      const nodeVersion = process.version;
      const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]);
      
      if (majorVersion >= 16) {
        this.log(`Node.js ${nodeVersion} ✓`, 'success');
        return true;
      } else {
        this.log(`Node.js ${nodeVersion} is too old. Please upgrade to Node.js 16 or higher.`, 'error');
        return false;
      }
    } catch (error) {
      this.log('Failed to check Node.js version', 'error');
      return false;
    }
  }

  checkNpmVersion() {
    this.log('Checking npm version...');
    try {
      const npmVersion = execSync('npm --version', { encoding: 'utf8' }).trim();
      const majorVersion = parseInt(npmVersion.split('.')[0]);
      
      if (majorVersion >= 8) {
        this.log(`npm ${npmVersion} ✓`, 'success');
        return true;
      } else {
        this.log(`npm ${npmVersion} is too old. Please upgrade to npm 8 or higher.`, 'warning');
        return true; // Not critical
      }
    } catch (error) {
      this.log('Failed to check npm version', 'error');
      return false;
    }
  }

  createDirectories() {
    this.log('Creating required directories...');
    
    this.requiredDirs.forEach(dir => {
      const dirPath = path.join(this.projectRoot, dir);
      
      if (!fs.existsSync(dirPath)) {
        try {
          fs.mkdirSync(dirPath, { recursive: true });
          this.log(`Created directory: ${dir}`, 'success');
          
          // Create .gitkeep files to ensure directories are tracked
          const gitkeepPath = path.join(dirPath, '.gitkeep');
          fs.writeFileSync(gitkeepPath, '');
        } catch (error) {
          this.log(`Failed to create directory: ${dir}`, 'error');
        }
      } else {
        this.log(`Directory already exists: ${dir}`, 'info');
      }
    });
  }

  setupEnvironment() {
    this.log('Setting up environment configuration...');
    
    if (!fs.existsSync(this.envFile)) {
      if (fs.existsSync(this.envExampleFile)) {
        try {
          fs.copyFileSync(this.envExampleFile, this.envFile);
          this.log('Created .env file from .env.example', 'success');
          this.log('Please update the .env file with your configuration', 'warning');
        } catch (error) {
          this.log('Failed to create .env file', 'error');
        }
      } else {
        this.log('.env.example file not found', 'error');
      }
    } else {
      this.log('.env file already exists', 'info');
    }
  }

  checkDatabase() {
    this.log('Database setup instructions:', 'info');
    console.log('\n  1. Install PostgreSQL (version 12 or higher)');
    console.log('  2. Create a database named "ai_hacktools"');
    console.log('  3. Update the database configuration in your .env file');
    console.log('  4. Run: npm run db:migrate (when available)');
    console.log('  5. Run: npm run db:seed (optional, when available)\n');
  }

  displayNextSteps() {
    this.log('\n=== NEXT STEPS ===', 'info');
    console.log('\n1. Configure your environment:');
    console.log('   - Update .env file with your database credentials');
    console.log('   - Add your Stripe API keys');
    console.log('   - Configure email settings');
    console.log('   - Set JWT secrets');
    
    console.log('\n2. Set up your database:');
    console.log('   - Install PostgreSQL');
    console.log('   - Create the ai_hacktools database');
    console.log('   - Run migrations when available');
    
    console.log('\n3. Start development:');
    console.log('   - npm run dev (start development server)');
    console.log('   - npm test (run tests)');
    console.log('   - npm run lint (check code quality)');
    
    console.log('\n4. Optional integrations:');
    console.log('   - Set up Redis for caching and rate limiting');
    console.log('   - Configure OpenAI API for AI features');
    console.log('   - Set up monitoring and analytics');
    
    this.log('\nSetup completed! Happy coding! 🚀', 'success');
  }

  run() {
    console.log('\n🚀 AI HackTools Development Setup\n');
    
    // Check prerequisites
    const nodeOk = this.checkNodeVersion();
    const npmOk = this.checkNpmVersion();
    
    if (!nodeOk || !npmOk) {
      this.log('Prerequisites not met. Please fix the issues above.', 'error');
      process.exit(1);
    }
    
    // Setup project
    this.createDirectories();
    this.setupEnvironment();
    this.checkDatabase();
    this.displayNextSteps();
  }
}

// Run setup if this file is executed directly
if (require.main === module) {
  const setup = new SetupManager();
  setup.run();
}

module.exports = SetupManager;