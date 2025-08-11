const express = require('express');
const { errors } = require('../middleware');
const { asyncHandler } = errors;

// Import route modules
const authRoutes = require('./auth');
const contentRoutes = require('./content');
const communityRoutes = require('./community');
const searchRoutes = require('./search');
const uploadRoutes = require('./uploads');
const adminRoutes = require('./admin');

const router = express.Router();

// Health check endpoint
router.get('/health',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      message: 'API is healthy',
      timestamp: new Date().toISOString(),
      version: process.env.API_VERSION || '1.0.0'
    });
  })
);

// API info endpoint
router.get('/info',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: {
        name: 'AI HackTools API',
        version: process.env.API_VERSION || '1.0.0',
        description: 'API for AI solutions, prompts, tools, and hustles platform',
        documentation: process.env.API_DOCS_URL || '/docs',
        endpoints: {
          auth: '/api/auth',
          content: '/api/content',
          community: '/api/community',
          search: '/api/search',
          uploads: '/api/uploads',
          admin: '/api/admin'
        },
        features: [
          'User authentication and authorization',
          'Content management (solutions, prompts, tools, hustles)',
          'Community posts and interactions',
          'Advanced search capabilities',
          'File upload and management',
          'Admin dashboard and controls',
          'Stripe payment integration',
          'Skool community integration',
          'Rate limiting and security',
          'Comprehensive logging and monitoring'
        ]
      }
    });
  })
);

// Mount route modules
router.use('/auth', authRoutes);
router.use('/content', contentRoutes);
router.use('/community', communityRoutes);
router.use('/search', searchRoutes);
router.use('/uploads', uploadRoutes);
router.use('/admin', adminRoutes);

// API status endpoint with detailed information
router.get('/status',
  asyncHandler(async (req, res) => {
    const { User, Content, CommunityPost } = require('../models');
    
    try {
      // Test database connectivity
      const [userCount, contentCount, postCount] = await Promise.all([
        User.count(),
        Content.count({ where: { status: 'published' } }),
        CommunityPost.count({ where: { status: 'published' } })
      ]);
      
      res.json({
        success: true,
        data: {
          api: 'operational',
          database: 'connected',
          timestamp: new Date().toISOString(),
          uptime: process.uptime(),
          memory: process.memoryUsage(),
          stats: {
            users: userCount,
            published_content: contentCount,
            published_posts: postCount
          },
          environment: process.env.NODE_ENV || 'development'
        }
      });
    } catch (error) {
      res.status(503).json({
        success: false,
        message: 'Service unavailable',
        error: {
          database: 'disconnected',
          details: error.message
        },
        timestamp: new Date().toISOString()
      });
    }
  })
);

// API documentation endpoint (placeholder)
router.get('/docs',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      message: 'API Documentation',
      data: {
        openapi: '3.0.0',
        info: {
          title: 'AI HackTools API',
          version: process.env.API_VERSION || '1.0.0',
          description: 'Comprehensive API for AI solutions, prompts, tools, and community platform'
        },
        servers: [
          {
            url: process.env.API_BASE_URL || 'http://localhost:3000/api',
            description: 'Development server'
          }
        ],
        paths: {
          '/auth': {
            description: 'Authentication and user management endpoints'
          },
          '/content': {
            description: 'Content management endpoints (solutions, prompts, tools, hustles)'
          },
          '/community': {
            description: 'Community posts and interactions'
          },
          '/search': {
            description: 'Search and discovery endpoints'
          },
          '/uploads': {
            description: 'File upload and management'
          },
          '/admin': {
            description: 'Administrative endpoints (admin access required)'
          }
        },
        components: {
          securitySchemes: {
            bearerAuth: {
              type: 'http',
              scheme: 'bearer',
              bearerFormat: 'JWT'
            },
            apiKey: {
              type: 'apiKey',
              in: 'header',
              name: 'X-API-Key'
            }
          }
        }
      }
    });
  })
);

// Rate limit info endpoint
router.get('/limits',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: {
        general: {
          requests_per_window: 1000,
          window_duration: '15 minutes',
          description: 'General API rate limit'
        },
        auth: {
          requests_per_window: 5,
          window_duration: '15 minutes',
          description: 'Authentication endpoints'
        },
        search: {
          requests_per_window: 100,
          window_duration: '15 minutes',
          description: 'Search endpoints'
        },
        uploads: {
          requests_per_window: 20,
          window_duration: '15 minutes',
          description: 'File upload endpoints'
        },
        content_creation: {
          requests_per_window: 10,
          window_duration: '15 minutes',
          description: 'Content creation endpoints'
        },
        note: 'Rate limits may vary based on user role and subscription status'
      }
    });
  })
);

// Feature flags endpoint
router.get('/features',
  asyncHandler(async (req, res) => {
    const features = {
      user_registration: process.env.REGISTRATION_ENABLED !== 'false',
      email_verification: process.env.EMAIL_VERIFICATION_REQUIRED === 'true',
      social_login: process.env.SOCIAL_LOGIN_ENABLED === 'true',
      file_uploads: process.env.FILE_UPLOADS_ENABLED !== 'false',
      community_posts: process.env.COMMUNITY_POSTS_ENABLED !== 'false',
      semantic_search: process.env.SEMANTIC_SEARCH_ENABLED === 'true',
      ai_image_generation: process.env.AI_IMAGE_GENERATION_ENABLED === 'true',
      automation_jobs: process.env.AUTOMATION_JOBS_ENABLED === 'true',
      stripe_payments: process.env.STRIPE_ENABLED === 'true',
      skool_integration: process.env.SKOOL_INTEGRATION_ENABLED === 'true',
      maintenance_mode: process.env.MAINTENANCE_MODE === 'true'
    };
    
    res.json({
      success: true,
      data: features
    });
  })
);

// API metrics endpoint (basic)
router.get('/metrics',
  asyncHandler(async (req, res) => {
    const metrics = {
      timestamp: new Date().toISOString(),
      uptime_seconds: process.uptime(),
      memory_usage: process.memoryUsage(),
      cpu_usage: process.cpuUsage(),
      node_version: process.version,
      platform: process.platform,
      arch: process.arch,
      environment: process.env.NODE_ENV || 'development'
    };
    
    res.json({
      success: true,
      data: metrics
    });
  })
);

// Ping endpoint for monitoring
router.get('/ping',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      message: 'pong',
      timestamp: new Date().toISOString()
    });
  })
);

// Version endpoint
router.get('/version',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: {
        api_version: process.env.API_VERSION || '1.0.0',
        node_version: process.version,
        build_date: process.env.BUILD_DATE || new Date().toISOString(),
        commit_hash: process.env.COMMIT_HASH || 'unknown',
        environment: process.env.NODE_ENV || 'development'
      }
    });
  })
);

module.exports = router;