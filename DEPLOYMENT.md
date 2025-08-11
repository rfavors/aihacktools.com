# AI HackTools - Deployment Guide

This document provides comprehensive deployment instructions for the AI HackTools platform across different hosting platforms.

## 🚀 Quick Deploy Options

### Coolify (Recommended)
[![Deploy on Coolify](https://img.shields.io/badge/Deploy%20on-Coolify-blue?style=for-the-badge)](docs/coolify-deployment.md)

### Docker Compose (Local/VPS)
```bash
git clone <your-repo>
cd aihacktoolsDotCom
cp .env.example .env
# Edit .env with your configuration
docker-compose up -d
```

### Manual Deployment (VPS/Dedicated Server)
See [Setup Guide](docs/setup-guide.md) for detailed instructions.

## 📋 Pre-Deployment Checklist

### Required Services
- [ ] **PostgreSQL 15+** - Primary database
- [ ] **Node.js 18+** - Runtime environment
- [ ] **Redis** (Optional) - Caching and sessions

### Required Environment Variables
- [ ] `DB_PASSWORD` - Secure database password
- [ ] `JWT_SECRET` - Strong JWT signing secret (32+ chars)
- [ ] `SESSION_SECRET` - Strong session secret (32+ chars)
- [ ] `BASE_URL` - Your application domain
- [ ] `CLIENT_URL` - Frontend domain (same as BASE_URL for monolith)

### Optional but Recommended
- [ ] `OPENAI_API_KEY` - For AI features
- [ ] `STRIPE_SECRET_KEY` - For payment processing
- [ ] Email service credentials - For notifications
- [ ] SSL certificate - For HTTPS

## 🐳 Docker Deployment

### Files Included
- `Dockerfile` - Production container configuration
- `docker-compose.yml` - Multi-service orchestration
- `.dockerignore` - Optimized build context
- `coolify.yml` - Coolify-specific configuration

### Build and Run
```bash
# Build the image
npm run docker:build

# Run with Docker Compose
npm run docker:run

# View logs
npm run docker:logs

# Stop services
npm run docker:stop
```

### Container Features
- **Multi-stage build** for optimized image size
- **Non-root user** for security
- **Health checks** for monitoring
- **Persistent volumes** for data
- **Automatic restarts** on failure

## 🌐 Platform-Specific Guides

### Coolify
**Best for**: Self-hosted, Heroku-like experience

📖 **[Complete Coolify Guide](docs/coolify-deployment.md)**

**Quick Steps:**
1. Create new project in Coolify
2. Connect your Git repository
3. Set environment variables
4. Deploy!

### Railway
**Best for**: Simple deployment, automatic scaling

```bash
# Install Railway CLI
npm install -g @railway/cli

# Login and deploy
railway login
railway link
railway up
```

### Render
**Best for**: Free tier, easy setup

1. Connect GitHub repository
2. Set build command: `npm install`
3. Set start command: `npm start`
4. Add environment variables
5. Deploy!

### DigitalOcean App Platform
**Best for**: Managed containers, scalability

1. Create new app from GitHub
2. Configure build settings
3. Add database component
4. Set environment variables
5. Deploy!

### AWS/GCP/Azure
**Best for**: Enterprise, custom requirements

Use Docker containers with:
- **AWS**: ECS, Fargate, or Elastic Beanstalk
- **GCP**: Cloud Run or GKE
- **Azure**: Container Instances or AKS

## 🔧 Environment Configuration

### Production Environment Template
Copy `.env.production` and update values:

```bash
cp .env.production .env
# Edit .env with your specific values
```

### Critical Security Settings
```env
# Generate strong secrets (use: openssl rand -base64 32)
JWT_SECRET=your_32_char_secret_here
SESSION_SECRET=your_32_char_secret_here

# Set your domain
BASE_URL=https://yourdomain.com
CORS_ORIGIN=https://yourdomain.com

# Production database
DATABASE_URL=postgresql://user:pass@host:5432/dbname
```

### Service Integration
```env
# Stripe (for payments)
STRIPE_SECRET_KEY=sk_live_...
STRIPE_PUBLISHABLE_KEY=pk_live_...

# OpenAI (for AI features)
OPENAI_API_KEY=sk-...

# Email service
EMAIL_HOST=smtp.sendgrid.net
EMAIL_USER=apikey
EMAIL_PASS=your_api_key
```

## 🗄️ Database Setup

### Automatic Setup (Recommended)
```bash
# Run after first deployment
npm run db:setup
```

### Manual Setup
```sql
-- Create database
CREATE DATABASE ai_hacktools;

-- Run migrations (copy from migrations/ folder)
\i 001-create-users.sql
\i 002-create-profiles.sql
-- ... (all migration files)
```

### Default Admin Account
After setup, login with:
- **Username**: `admin`
- **Email**: `admin@aihacktools.com`
- **Password**: `admin123`

⚠️ **Change the password immediately!**

## 📊 Monitoring and Health Checks

### Health Endpoint
```bash
curl https://yourdomain.com/health
```

Returns:
```json
{
  "status": "ok",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "uptime": 3600,
  "environment": "production",
  "version": "1.0.0"
}
```

### Monitoring Setup
- **Uptime**: Use health endpoint
- **Logs**: Application logs to stdout/stderr
- **Metrics**: CPU, memory, database connections
- **Alerts**: Set up for health check failures

## 🔒 Security Checklist

### Pre-Production
- [ ] Change all default passwords
- [ ] Set strong JWT/session secrets
- [ ] Configure HTTPS/SSL
- [ ] Set proper CORS origins
- [ ] Enable rate limiting
- [ ] Configure file upload restrictions
- [ ] Set up database backups
- [ ] Review environment variables

### Post-Production
- [ ] Monitor security logs
- [ ] Regular security updates
- [ ] Backup verification
- [ ] Access control review
- [ ] SSL certificate renewal

## 🚨 Troubleshooting

### Common Issues

#### Database Connection Failed
```bash
# Test database connection
node -e "const { Pool } = require('pg'); const pool = new Pool({ connectionString: process.env.DATABASE_URL }); pool.query('SELECT NOW()', console.log);"
```

#### Health Check Failing
```bash
# Test health endpoint
curl -v http://localhost:3000/health

# Check application logs
docker logs <container_name>
```

#### File Upload Issues
```bash
# Check upload directory permissions
ls -la uploads/

# Check environment variables
echo $MAX_FILE_SIZE
echo $UPLOAD_PATH
```

### Debug Commands
```bash
# Container shell access
docker exec -it <container> /bin/sh

# View application logs
npm run docker:logs

# Database connection test
npm run health
```

## 📈 Performance Optimization

### Recommended Resources
- **CPU**: 1-2 cores minimum
- **Memory**: 2GB minimum, 4GB recommended
- **Storage**: 20GB+ for database and uploads
- **Network**: CDN for static assets

### Scaling Considerations
- **Horizontal scaling**: Load balancer + multiple instances
- **Database**: Read replicas for high traffic
- **Caching**: Redis for sessions and data
- **CDN**: Static asset delivery

## 🔄 Updates and Maintenance

### Application Updates
```bash
# Pull latest changes
git pull origin main

# Rebuild and deploy
npm run docker:build
npm run docker:run
```

### Database Migrations
```bash
# Run new migrations
npm run db:migrate
```

### Backup Strategy
```bash
# Database backup
pg_dump $DATABASE_URL > backup_$(date +%Y%m%d).sql

# File backup
tar -czf uploads_backup_$(date +%Y%m%d).tar.gz uploads/
```

## 📞 Support

If you encounter deployment issues:

1. **Check logs** for error messages
2. **Verify environment variables** are set correctly
3. **Test database connection** manually
4. **Review platform-specific guides**
5. **Check health endpoint** response

## 🎯 Next Steps After Deployment

1. **Change admin password**
2. **Configure domain and SSL**
3. **Set up monitoring**
4. **Configure backups**
5. **Test all features**
6. **Set up CI/CD** for future updates

Happy deploying! 🚀

---

**Need help?** Check our [Setup Guide](docs/setup-guide.md) or [Coolify Deployment Guide](docs/coolify-deployment.md) for detailed instructions.