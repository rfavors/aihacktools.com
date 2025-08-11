# 🚀 Coolify Deployment Checklist for AI HackTools

## ✅ Pre-Deployment Verification

### 1. Code Quality & Functionality
- [x] All critical bugs fixed (ValidationError, toSafeJSON, handle generation)
- [x] Authentication system working (registration & login)
- [x] Database operations functional
- [x] Health endpoint responding at `/health`
- [x] Server starts without errors

### 2. Configuration Files
- [x] `coolify.yml` - Coolify deployment configuration
- [x] `Dockerfile` - Production container setup
- [x] `.env.production` - Production environment template
- [x] `package.json` - All dependencies included (pg, sequelize, etc.)

### 3. Database Configuration
- [x] PostgreSQL driver (pg) included in dependencies
- [x] Database config supports both SQLite (dev) and PostgreSQL (prod)
- [x] Environment variable switching implemented

## 🔧 Coolify Setup Steps

### 1. Environment Variables (CRITICAL)
Copy these from `.env.production` and update with your values:

```bash
# Database (Coolify will provide these)
DB_HOST=postgres
DB_PORT=5432
DB_NAME=ai_hacktools
DB_USER=postgres
DB_PASSWORD=YOUR_SECURE_PASSWORD
DATABASE_URL=postgresql://postgres:YOUR_SECURE_PASSWORD@postgres:5432/ai_hacktools

# Security (MUST CHANGE)
JWT_SECRET=YOUR_SECURE_JWT_SECRET_32_CHARS_MIN
JWT_REFRESH_SECRET=YOUR_SECURE_REFRESH_SECRET_32_CHARS_MIN
SESSION_SECRET=YOUR_SECURE_SESSION_SECRET_32_CHARS_MIN

# Application URLs (UPDATE WITH YOUR DOMAIN)
BASE_URL=https://your-domain.com
CLIENT_URL=https://your-domain.com
CORS_ORIGIN=https://your-domain.com

# Optional Services
OPENAI_API_KEY=sk-your_openai_api_key
STRIPE_SECRET_KEY=sk_live_your_stripe_secret_key
STRIPE_PUBLISHABLE_KEY=pk_live_your_stripe_publishable_key
EMAIL_HOST=smtp.sendgrid.net
EMAIL_USER=apikey
EMAIL_PASS=your_sendgrid_api_key
EMAIL_FROM=noreply@your-domain.com

# Redis (if using Coolify Redis service)
REDIS_URL=redis://redis:6379
```

### 2. Coolify Project Setup
1. Create new project in Coolify
2. Connect your Git repository
3. Select `coolify.yml` configuration
4. Add environment variables from above
5. Configure domain/subdomain

### 3. Service Dependencies
The `coolify.yml` includes:
- **PostgreSQL 15** - Primary database
- **Redis 7** - Caching (optional)
- **App Service** - Node.js application

### 4. Health Checks
- Application: `GET /health`
- Database: Built-in PostgreSQL health check
- Redis: Built-in Redis health check

## 🔒 Security Checklist

### Before Going Live
- [ ] Change all default passwords
- [ ] Generate strong JWT secrets (32+ characters)
- [ ] Set production domain URLs
- [ ] Configure CORS for your domain only
- [ ] Enable HTTPS/SSL
- [ ] Set up database backups
- [ ] Configure rate limiting
- [ ] Review file upload restrictions

### Environment Variables to Change
```bash
# Generate secure secrets
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Update these in Coolify:
JWT_SECRET=<generated-secret>
JWT_REFRESH_SECRET=<generated-secret>
SESSION_SECRET=<generated-secret>
DB_PASSWORD=<secure-password>
```

## 🚀 Deployment Process

### 1. Push to Repository
```bash
git add .
git commit -m "Ready for Coolify deployment"
git push origin main
```

### 2. Deploy in Coolify
1. Trigger deployment from Coolify dashboard
2. Monitor build logs
3. Check health endpoint after deployment
4. Verify database connection

### 3. Post-Deployment Verification
```bash
# Test health endpoint
curl https://your-domain.com/health

# Test API info
curl https://your-domain.com/api/info

# Test registration (optional)
curl -X POST https://your-domain.com/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"Test123!@#","terms_accepted":true}'
```

## 📊 Monitoring & Maintenance

### Health Monitoring
- **Application**: `https://your-domain.com/health`
- **API Status**: `https://your-domain.com/api/status`
- **Metrics**: `https://your-domain.com/api/metrics`

### Log Monitoring
- Application logs: Coolify dashboard
- Database logs: PostgreSQL service logs
- Error tracking: Check `/api/status` endpoint

### Backup Strategy
- Database: Coolify automatic PostgreSQL backups
- Files: Volume backups for uploads
- Configuration: Environment variables backup

## 🔧 Troubleshooting

### Common Issues

#### Database Connection Failed
```bash
# Check environment variables
echo $DATABASE_URL

# Verify PostgreSQL service is running
# Check Coolify service status
```

#### Health Check Failing
```bash
# Check application logs in Coolify
# Verify port 3000 is accessible
# Check if all environment variables are set
```

#### Build Failures
```bash
# Common causes:
# - Missing dependencies in package.json
# - Node.js version mismatch
# - Build context issues
```

### Debug Commands
```bash
# Test database connection
node -e "const { Pool } = require('pg'); const pool = new Pool({ connectionString: process.env.DATABASE_URL }); pool.query('SELECT NOW()', console.log);"

# Check environment
node -e "console.log(process.env.NODE_ENV, process.env.DATABASE_URL)"
```

## 📞 Support

- **Documentation**: `/docs` folder
- **API Docs**: `https://your-domain.com/api/docs`
- **Health Status**: `https://your-domain.com/health`

---

**Ready for deployment!** 🎉

The application has been tested and verified to work correctly. All critical issues have been resolved, and the configuration is optimized for Coolify deployment.