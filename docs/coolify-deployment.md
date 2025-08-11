# AI HackTools - Coolify Deployment Guide

This guide will help you deploy the AI HackTools platform on Coolify, a self-hosted alternative to Heroku and Netlify.

## Prerequisites

- Coolify instance running and accessible
- Domain name (optional but recommended)
- PostgreSQL database (can be deployed with Coolify)
- Basic understanding of environment variables

## Deployment Options

### Option 1: Deploy with Coolify's Built-in PostgreSQL

This is the recommended approach for most users.

### Option 2: Deploy with External PostgreSQL

Use this if you have an existing PostgreSQL instance.

## Step-by-Step Deployment

### 1. Prepare Your Repository

Ensure your repository contains these files:
- `Dockerfile` ✅
- `docker-compose.yml` ✅
- `coolify.yml` ✅
- `.dockerignore` ✅

### 2. Create a New Project in Coolify

1. Log into your Coolify dashboard
2. Click "New Project"
3. Choose "Git Repository"
4. Connect your repository (GitHub, GitLab, etc.)
5. Select the AI HackTools repository

### 3. Configure Environment Variables

In Coolify, set these **required** environment variables:

#### Database Configuration
```env
DB_HOST=postgres
DB_PORT=5432
DB_NAME=ai_hacktools
DB_USER=postgres
DB_PASSWORD=your_secure_database_password
DATABASE_URL=postgresql://postgres:your_secure_database_password@postgres:5432/ai_hacktools
```

#### Security Configuration
```env
JWT_SECRET=your_super_secure_jwt_secret_at_least_32_characters
SESSION_SECRET=your_super_secure_session_secret_at_least_32_characters
```

#### Application Configuration
```env
NODE_ENV=production
PORT=3000
BASE_URL=https://your-domain.com
CLIENT_URL=https://your-domain.com
CORS_ORIGIN=https://your-domain.com
```

#### Optional Services (for full functionality)
```env
# OpenAI Integration
OPENAI_API_KEY=sk-your_openai_api_key
OPENAI_MODEL=gpt-3.5-turbo

# Stripe Payment Processing
STRIPE_SECRET_KEY=sk_live_your_stripe_secret_key
STRIPE_PUBLISHABLE_KEY=pk_live_your_stripe_publishable_key
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret

# Email Configuration
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password
EMAIL_FROM=noreply@your-domain.com

# Redis (optional, for caching)
REDIS_URL=redis://redis:6379
```

### 4. Configure Services

#### Main Application Service
- **Name**: `ai-hacktools`
- **Port**: `3000`
- **Health Check**: `/health`
- **Build Context**: `.`
- **Dockerfile**: `Dockerfile`

#### PostgreSQL Service
- **Name**: `postgres`
- **Image**: `postgres:15-alpine`
- **Environment Variables**:
  ```env
  POSTGRES_DB=ai_hacktools
  POSTGRES_USER=postgres
  POSTGRES_PASSWORD=your_secure_database_password
  ```
- **Volume**: Mount persistent storage for `/var/lib/postgresql/data`

#### Redis Service (Optional)
- **Name**: `redis`
- **Image**: `redis:7-alpine`
- **Volume**: Mount persistent storage for `/data`

### 5. Configure Volumes

Create these persistent volumes:
- `ai-hacktools-postgres` → `/var/lib/postgresql/data`
- `ai-hacktools-uploads` → `/app/uploads`
- `ai-hacktools-logs` → `/app/logs`
- `ai-hacktools-redis` → `/data` (if using Redis)

### 6. Configure Domain and SSL

1. In Coolify, go to your application settings
2. Add your domain name
3. Enable SSL (Let's Encrypt)
4. Configure reverse proxy settings

### 7. Deploy

1. Click "Deploy" in Coolify
2. Monitor the build logs
3. Wait for the deployment to complete

### 8. Initialize Database

After the first deployment, you need to initialize the database:

1. Access the application container terminal in Coolify
2. Run the database setup:
   ```bash
   npm run db:setup
   ```

Alternatively, you can run this as a one-time job in Coolify.

## Post-Deployment Configuration

### 1. Change Default Admin Password

1. Access your deployed application
2. Login with default credentials:
   - Username: `admin`
   - Password: `admin123`
3. Immediately change the password in the admin panel

### 2. Configure Stripe Webhooks (if using payments)

1. In your Stripe dashboard, add a webhook endpoint:
   - URL: `https://your-domain.com/api/webhooks/stripe`
   - Events: Select all payment-related events
2. Copy the webhook secret to your `STRIPE_WEBHOOK_SECRET` environment variable
3. Redeploy the application

### 3. Test Email Configuration

1. Try the "Forgot Password" feature
2. Check if emails are being sent correctly
3. Verify email templates are working

## Monitoring and Maintenance

### Health Checks

The application includes a health check endpoint at `/health` that returns:
```json
{
  "status": "ok",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "uptime": 3600,
  "environment": "production",
  "version": "1.0.0"
}
```

### Logs

Access application logs through:
1. Coolify dashboard → Application → Logs
2. Container logs: `docker logs <container_name>`

### Database Backups

Set up automated backups in Coolify:
1. Go to PostgreSQL service settings
2. Enable automated backups
3. Configure backup retention policy

### Updates and Maintenance

1. **Application Updates**: Push to your repository, Coolify will auto-deploy
2. **Database Migrations**: Run `npm run db:migrate` in the container
3. **Security Updates**: Regularly update base Docker images

## Troubleshooting

### Common Issues

#### 1. Database Connection Failed
**Symptoms**: Application fails to start, database connection errors
**Solutions**:
- Verify database environment variables
- Check if PostgreSQL service is running
- Ensure database name and credentials are correct

#### 2. Health Check Failing
**Symptoms**: Coolify shows service as unhealthy
**Solutions**:
- Check application logs for startup errors
- Verify port 3000 is accessible
- Ensure health endpoint `/health` is responding

#### 3. File Upload Issues
**Symptoms**: Cannot upload files, permission errors
**Solutions**:
- Check volume mounts for `/app/uploads`
- Verify file permissions in container
- Check `MAX_FILE_SIZE` environment variable

#### 4. Email Not Working
**Symptoms**: Password reset emails not sent
**Solutions**:
- Verify SMTP credentials
- Check email service logs
- Test with a different email provider

### Debug Commands

Access container shell:
```bash
docker exec -it <container_name> /bin/sh
```

Check database connection:
```bash
node -e "const { Pool } = require('pg'); const pool = new Pool({ connectionString: process.env.DATABASE_URL }); pool.query('SELECT NOW()', (err, res) => { console.log(err ? 'Error: ' + err.message : 'Connected: ' + res.rows[0].now); pool.end(); });"
```

Test health endpoint:
```bash
curl http://localhost:3000/health
```

## Security Considerations

### Production Checklist

- [ ] Changed default admin password
- [ ] Set strong JWT and session secrets
- [ ] Configured HTTPS/SSL
- [ ] Set up proper CORS origins
- [ ] Enabled rate limiting
- [ ] Configured file upload restrictions
- [ ] Set up database backups
- [ ] Configured monitoring and alerts
- [ ] Updated all default passwords
- [ ] Reviewed and set all environment variables

### Environment Variables Security

- Use Coolify's encrypted environment variables
- Never commit secrets to your repository
- Rotate secrets regularly
- Use different secrets for different environments

## Performance Optimization

### Recommended Settings

- **CPU**: 1-2 cores minimum
- **Memory**: 2GB minimum, 4GB recommended
- **Storage**: 20GB minimum for database and uploads

### Scaling

- Enable horizontal scaling in Coolify for high traffic
- Consider using Redis for session storage
- Set up CDN for static assets
- Optimize database queries and add indexes

## Support

If you encounter issues:
1. Check the application logs in Coolify
2. Review this troubleshooting guide
3. Check the main setup documentation
4. Verify all environment variables are set correctly

Happy deploying! 🚀