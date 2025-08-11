# AI HackTools: Solutions, Prompts & Hustles

🚀 **The ultimate hub for AI operations and prompt engineering**

A comprehensive platform for AI solutions, prompts, tools, and community-driven content with advanced search capabilities, user management, and payment integration.

## 🌟 Features

### Core Functionality
- **Content Management**: Solutions, prompts, tools, and hustles with rich metadata
- **Community Platform**: User-generated posts with moderation and engagement features
- **Advanced Search**: Keyword, semantic, and hybrid search capabilities
- **File Management**: Secure upload, processing, and download system
- **User Authentication**: JWT-based auth with role-based access control
- **Payment Integration**: Stripe integration for premium content access
- **Admin Dashboard**: Comprehensive admin controls and analytics

### Technical Features
- **RESTful API**: Well-structured API with comprehensive documentation
- **Database**: PostgreSQL with Sequelize ORM
- **Security**: Rate limiting, CORS, helmet, input validation
- **Logging**: Winston-based logging with rotation
- **Monitoring**: Health checks, metrics, and status endpoints
- **Error Handling**: Centralized error management with custom error types

## 🛠️ Tech Stack

- **Backend**: Node.js, Express.js
- **Database**: PostgreSQL with Sequelize ORM
- **Authentication**: JWT, bcrypt
- **Validation**: Joi
- **File Processing**: Multer, Sharp
- **Search**: Full-text search with indexing
- **Payments**: Stripe
- **Logging**: Winston
- **Security**: Helmet, CORS, Rate Limiting
- **Testing**: Jest, Supertest
- **Code Quality**: ESLint, Prettier

## 📋 Prerequisites

- Node.js >= 16.0.0
- npm >= 8.0.0
- PostgreSQL >= 12
- Redis (optional, for rate limiting)

## 🚀 Quick Start

### 1. Clone the Repository
```bash
git clone https://github.com/thegeektrepreneur/ai-hacktools.git
cd ai-hacktools
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Setup
Copy the example environment file and configure your settings:
```bash
cp .env.example .env
```

Update the `.env` file with your configuration:
```env
# Server Configuration
PORT=3000
NODE_ENV=development
API_VERSION=1.0.0
BASE_URL=http://localhost:3000

# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=ai_hacktools
DB_USER=your_db_user
DB_PASSWORD=your_db_password

# JWT Configuration
JWT_SECRET=your_super_secret_jwt_key
JWT_EXPIRES_IN=7d
JWT_REFRESH_SECRET=your_refresh_secret
JWT_REFRESH_EXPIRES_IN=30d

# Stripe Configuration
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Email Configuration
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password

# Redis Configuration (optional)
REDIS_URL=redis://localhost:6379

# File Upload Configuration
MAX_UPLOAD_SIZE=50MB
UPLOAD_PATH=./uploads

# Security Configuration
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

### 4. Database Setup
Create your PostgreSQL database and run migrations:
```bash
# Create database (using psql)
psql -U postgres -c "CREATE DATABASE ai_hacktools;"

# Run migrations
npm run db:migrate

# Seed database (optional)
npm run db:seed
```

### 5. Start the Server
```bash
# Development mode with auto-reload
npm run dev

# Production mode
npm start
```

The server will start on `http://localhost:3000`

## 📚 API Documentation

### Base URL
```
http://localhost:3000/api
```

### Authentication
Most endpoints require authentication. Include the JWT token in the Authorization header:
```
Authorization: Bearer <your_jwt_token>
```

### Main Endpoints

#### Health & Info
- `GET /api/health` - Health check
- `GET /api/info` - API information
- `GET /api/status` - Detailed status
- `GET /api/docs` - API documentation

#### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/refresh` - Refresh token
- `POST /api/auth/logout` - Logout
- `POST /api/auth/forgot-password` - Password reset
- `POST /api/auth/reset-password` - Reset password

#### Content Management
- `GET /api/content` - List all content
- `GET /api/content/:slug` - Get content by slug
- `POST /api/content` - Create content (admin)
- `PUT /api/content/:id` - Update content
- `DELETE /api/content/:id` - Delete content
- `POST /api/content/:id/reactions` - Add reaction
- `GET /api/content/:id/comments` - Get comments

#### Community
- `GET /api/community` - List community posts
- `GET /api/community/:id` - Get specific post
- `POST /api/community` - Create post
- `PUT /api/community/:id` - Update post
- `DELETE /api/community/:id` - Delete post
- `POST /api/community/:id/reactions` - Add reaction

#### Search
- `GET /api/search?q=query` - Global search
- `GET /api/search/semantic` - Semantic search
- `GET /api/search/hybrid` - Hybrid search
- `GET /api/search/suggestions` - Autocomplete

#### File Uploads
- `POST /api/uploads/single` - Upload single file
- `POST /api/uploads/multiple` - Upload multiple files
- `GET /api/uploads` - List user uploads
- `GET /api/uploads/:id/download` - Download file
- `DELETE /api/uploads/:id` - Delete upload

#### Admin (Admin Only)
- `GET /api/admin/dashboard` - Admin dashboard
- `GET /api/admin/users` - Manage users
- `GET /api/admin/content` - Manage content
- `GET /api/admin/flags` - Handle flags
- `GET /api/admin/analytics` - View analytics

### Response Format
All API responses follow this format:
```json
{
  "success": true,
  "data": {},
  "message": "Optional message",
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "pages": 5
  }
}
```

### Error Format
```json
{
  "success": false,
  "error": {
    "type": "ValidationError",
    "message": "Invalid input data",
    "details": []
  }
}
```

## 🗄️ Database Schema

### Core Tables
- **users** - User accounts and authentication
- **profiles** - Extended user profile information
- **plans** - Subscription plans
- **subscriptions** - User subscriptions
- **content** - Solutions, prompts, tools, hustles
- **community_posts** - User-generated community content
- **comments** - Comments on content and posts
- **reactions** - Likes, hearts, etc.
- **uploads** - File upload metadata
- **search_index** - Search indexing table
- **flags** - Content moderation flags
- **automation_jobs** - Background job tracking

## 🧪 Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

## 🔍 Code Quality

```bash
# Lint code
npm run lint

# Fix linting issues
npm run lint:fix

# Security audit
npm run security:audit

# Fix security issues
npm run security:fix
```

## 📊 Monitoring & Logging

### Logs
Logs are stored in the `logs/` directory:
- `combined.log` - All logs
- `error.log` - Error logs only
- `exceptions.log` - Uncaught exceptions
- `rejections.log` - Unhandled promise rejections

### Monitoring Endpoints
- `/api/health` - Basic health check
- `/api/status` - Detailed system status
- `/api/metrics` - System metrics
- `/api/ping` - Simple ping endpoint

## 🐳 Docker Support

```bash
# Build Docker image
npm run docker:build

# Run Docker container
npm run docker:run
```

## 🚀 Deployment

### Environment Variables for Production
```env
NODE_ENV=production
PORT=3000
DB_SSL=true
SESSION_SECRET=your_session_secret
CORS_ORIGIN=https://yourdomain.com
```

### Database Migrations
```bash
# Run migrations in production
NODE_ENV=production npm run db:migrate
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines
- Follow the existing code style
- Write tests for new features
- Update documentation as needed
- Ensure all tests pass before submitting

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 👨‍💻 Author

**The Geektrepreneur**
- Website: [https://a.i.hacktools.com](https://a.i.hacktools.com)
- GitHub: [@thegeektrepreneur](https://github.com/thegeektrepreneur)

## 🙏 Acknowledgments

- Express.js community for the excellent framework
- Sequelize team for the robust ORM
- All contributors who help improve this project

## 📞 Support

If you have any questions or need help, please:
1. Check the [documentation](https://a.i.hacktools.com/docs)
2. Search [existing issues](https://github.com/thegeektrepreneur/ai-hacktools/issues)
3. Create a [new issue](https://github.com/thegeektrepreneur/ai-hacktools/issues/new)

---

**Made with ❤️ by The Geektrepreneur**