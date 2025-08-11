# AI HackTools Setup Guide

This guide will help you set up the AI HackTools platform on your local development environment.

## Prerequisites

### 1. Node.js and npm
- Download and install Node.js (v18 or higher) from [nodejs.org](https://nodejs.org/)
- npm comes bundled with Node.js

### 2. PostgreSQL Database

#### Windows Installation:
1. Download PostgreSQL from [postgresql.org](https://www.postgresql.org/download/windows/)
2. Run the installer and follow these steps:
   - Choose installation directory (default is fine)
   - Select components: PostgreSQL Server, pgAdmin 4, Stack Builder
   - Set data directory (default is fine)
   - **Set password for postgres user** (remember this password!)
   - Set port (default 5432 is fine)
   - Choose locale (default is fine)
3. Complete the installation
4. Add PostgreSQL to your PATH:
   - Open System Properties → Advanced → Environment Variables
   - Add `C:\Program Files\PostgreSQL\15\bin` to your PATH
   - Restart your terminal/IDE

#### Alternative: Using Docker
If you prefer Docker:
```bash
docker run --name postgres-aihacktools -e POSTGRES_PASSWORD=yourpassword -p 5432:5432 -d postgres:15
```

### 3. Git (Optional but recommended)
- Download from [git-scm.com](https://git-scm.com/)

## Project Setup

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Environment Configuration
1. Copy the environment template:
   ```bash
   copy .env.example .env
   ```

2. Edit the `.env` file and update these critical values:
   ```env
   # Database Configuration
   DB_PASSWORD=your_postgres_password_here
   DATABASE_URL=postgresql://postgres:your_postgres_password_here@localhost:5432/ai_hacktools
   
   # Security (Generate strong secrets for production)
   JWT_SECRET=your_super_secret_jwt_key_change_this_in_production
   SESSION_SECRET=your_session_secret_change_this_in_production
   
   # Optional: API Keys (for full functionality)
   OPENAI_API_KEY=sk-your_openai_api_key
   STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key
   STRIPE_PUBLISHABLE_KEY=pk_test_your_stripe_publishable_key
   ```

### Step 3: Database Setup
1. **Verify PostgreSQL is running:**
   ```bash
   psql --version
   ```
   If this fails, PostgreSQL is not in your PATH or not installed.

2. **Test database connection:**
   ```bash
   psql -U postgres -h localhost
   ```
   Enter your postgres password when prompted.

3. **Create and setup the database:**
   ```bash
   npm run db:setup
   ```
   This will:
   - Create the `ai_hacktools` database
   - Run all migrations to create tables
   - Seed initial data (admin user, plans)

### Step 4: Start Development Server
```bash
npm run dev
```

The application will be available at: http://localhost:3000

## Default Login Credentials

After database setup, you can login with:
- **Username:** admin
- **Email:** admin@aihacktools.com
- **Password:** admin123

⚠️ **Important:** Change the admin password immediately in production!

## Available Scripts

### Development
```bash
npm run dev          # Start development server with hot reload
npm start            # Start production server
npm test             # Run tests
npm run lint         # Run ESLint
npm run lint:fix     # Fix ESLint issues automatically
```

### Database Management
```bash
npm run db:setup     # Create database and run migrations
npm run db:reset     # ⚠️ Reset database (deletes all data)
npm run db:migrate   # Run migrations only
npm run db:seed      # Seed data only
```

### Production
```bash
npm run build        # Build for production
npm run start:prod   # Start production server
```

## Troubleshooting

### Common Issues

#### 1. "psql: command not found" or "psql is not recognized"
**Solution:** PostgreSQL is not installed or not in PATH
- Install PostgreSQL following the instructions above
- Add PostgreSQL bin directory to your PATH
- Restart your terminal

#### 2. "password authentication failed for user 'postgres'"
**Solution:** Incorrect database password
- Update `DB_PASSWORD` in your `.env` file
- Make sure it matches the password you set during PostgreSQL installation

#### 3. "database 'ai_hacktools' does not exist"
**Solution:** Run the database setup
```bash
npm run db:setup
```

#### 4. "Port 3000 is already in use"
**Solution:** Change the port in `.env`
```env
PORT=3001
```

#### 5. "Cannot connect to database"
**Solution:** Check if PostgreSQL service is running
- Windows: Check Services → PostgreSQL
- Or restart PostgreSQL service

#### 6. Permission denied errors
**Solution:** Run terminal as administrator (Windows)

### Database Connection Test

To test your database connection manually:
```bash
node -e "const { Pool } = require('pg'); const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:yourpassword@localhost:5432/ai_hacktools' }); pool.query('SELECT NOW()', (err, res) => { if (err) console.error('❌ Connection failed:', err.message); else console.log('✅ Database connected:', res.rows[0].now); pool.end(); });"
```

### Reset Everything

If you want to start fresh:
```bash
# Reset database
npm run db:reset

# Reinstall dependencies
rmdir /s node_modules
npm install

# Setup database again
npm run db:setup
```

## Production Deployment

### Environment Variables
For production, make sure to:
1. Use strong, unique secrets for JWT_SECRET and SESSION_SECRET
2. Set NODE_ENV=production
3. Configure proper database credentials
4. Set up SSL for database connections
5. Configure email service credentials
6. Set up Stripe keys for payments
7. Configure OpenAI API key for AI features

### Security Checklist
- [ ] Change default admin password
- [ ] Use strong JWT secrets
- [ ] Enable HTTPS
- [ ] Configure CORS properly
- [ ] Set up rate limiting
- [ ] Configure file upload restrictions
- [ ] Set up database backups
- [ ] Configure monitoring and logging

## Getting Help

If you encounter issues:
1. Check this troubleshooting guide
2. Review the error messages carefully
3. Check the database schema documentation
4. Ensure all environment variables are set correctly
5. Verify PostgreSQL is running and accessible

## Next Steps

After successful setup:
1. Explore the admin dashboard
2. Create your first content
3. Test the community features
4. Configure additional integrations (Stripe, OpenAI)
5. Customize the platform for your needs

Happy coding! 🚀