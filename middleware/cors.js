const cors = require('cors');

// Allowed origins based on environment
const getAllowedOrigins = () => {
  const origins = [];
  
  // Production domains
  if (process.env.FRONTEND_URL) {
    origins.push(process.env.FRONTEND_URL);
  }
  
  if (process.env.DOMAIN) {
    origins.push(`https://${process.env.DOMAIN}`);
    origins.push(`https://www.${process.env.DOMAIN}`);
  }
  
  // Development origins
  if (process.env.NODE_ENV === 'development') {
    origins.push('http://localhost:3000');
    origins.push('http://localhost:3001');
    origins.push('http://localhost:5173'); // Vite default
    origins.push('http://127.0.0.1:3000');
    origins.push('http://127.0.0.1:5173');
  }
  
  // Additional allowed origins from environment
  if (process.env.ALLOWED_ORIGINS) {
    const additionalOrigins = process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim());
    origins.push(...additionalOrigins);
  }
  
  return origins;
};

// CORS configuration
const corsOptions = {
  origin: (origin, callback) => {
    const allowedOrigins = getAllowedOrigins();
    
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) {
      return callback(null, true);
    }
    
    // Check if origin is allowed
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    
    // In development, allow all localhost origins
    if (process.env.NODE_ENV === 'development' && origin.includes('localhost')) {
      return callback(null, true);
    }
    
    // Reject origin
    const error = new Error(`Origin ${origin} not allowed by CORS policy`);
    error.status = 403;
    callback(error);
  },
  
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  
  allowedHeaders: [
    'Origin',
    'X-Requested-With',
    'Content-Type',
    'Accept',
    'Authorization',
    'X-API-Key',
    'X-Request-ID',
    'X-Client-Version',
    'Cache-Control',
    'Pragma'
  ],
  
  exposedHeaders: [
    'X-Total-Count',
    'X-Page-Count',
    'X-Current-Page',
    'X-Per-Page',
    'X-RateLimit-Limit',
    'X-RateLimit-Remaining',
    'X-RateLimit-Reset',
    'X-Request-ID',
    'Content-Disposition'
  ],
  
  credentials: true, // Allow cookies and authorization headers
  
  maxAge: 86400, // 24 hours - how long browsers can cache preflight responses
  
  preflightContinue: false,
  optionsSuccessStatus: 200 // Some legacy browsers choke on 204
};

// Create CORS middleware
const corsMiddleware = cors(corsOptions);

// Strict CORS for admin endpoints
const adminCorsOptions = {
  ...corsOptions,
  origin: (origin, callback) => {
    const allowedOrigins = getAllowedOrigins();
    
    // Only allow specific admin origins
    const adminOrigins = [
      process.env.ADMIN_URL,
      process.env.FRONTEND_URL
    ].filter(Boolean);
    
    if (process.env.NODE_ENV === 'development') {
      adminOrigins.push('http://localhost:3000', 'http://localhost:3001');
    }
    
    if (!origin || adminOrigins.includes(origin)) {
      return callback(null, true);
    }
    
    const error = new Error('Admin access not allowed from this origin');
    error.status = 403;
    callback(error);
  }
};

const adminCorsMiddleware = cors(adminCorsOptions);

// API-only CORS (no credentials)
const apiCorsOptions = {
  ...corsOptions,
  credentials: false, // No cookies for API endpoints
  origin: '*', // Allow all origins for public API
  methods: ['GET', 'POST', 'OPTIONS']
};

const apiCorsMiddleware = cors(apiCorsOptions);

// Public CORS for marketing pages
const publicCorsOptions = {
  origin: '*',
  methods: ['GET', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Accept'],
  credentials: false,
  maxAge: 86400
};

const publicCorsMiddleware = cors(publicCorsOptions);

// Webhook CORS (very restrictive)
const webhookCorsOptions = {
  origin: false, // No browser access
  methods: ['POST'],
  allowedHeaders: ['Content-Type', 'X-Webhook-Signature', 'User-Agent'],
  credentials: false
};

const webhookCorsMiddleware = cors(webhookCorsOptions);

// Dynamic CORS based on request path
const dynamicCors = (req, res, next) => {
  let corsHandler;
  
  // Admin routes
  if (req.path.startsWith('/admin')) {
    corsHandler = adminCorsMiddleware;
  }
  // API routes
  else if (req.path.startsWith('/api/v1/public')) {
    corsHandler = apiCorsMiddleware;
  }
  // Webhook routes
  else if (req.path.startsWith('/webhooks')) {
    corsHandler = webhookCorsMiddleware;
  }
  // Public marketing routes
  else if (req.path.startsWith('/public') || req.path === '/') {
    corsHandler = publicCorsMiddleware;
  }
  // Default CORS
  else {
    corsHandler = corsMiddleware;
  }
  
  corsHandler(req, res, next);
};

// CORS error handler
const corsErrorHandler = (err, req, res, next) => {
  if (err.message && err.message.includes('CORS')) {
    return res.status(403).json({
      success: false,
      message: 'CORS policy violation',
      code: 'CORS_ERROR',
      origin: req.get('Origin') || 'unknown'
    });
  }
  next(err);
};

// Security headers middleware
const securityHeaders = (req, res, next) => {
  // Prevent clickjacking
  res.setHeader('X-Frame-Options', 'DENY');
  
  // Prevent MIME type sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');
  
  // Enable XSS protection
  res.setHeader('X-XSS-Protection', '1; mode=block');
  
  // Referrer policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  // Content Security Policy
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.stripe.com https://www.google-analytics.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https: blob:",
    "media-src 'self' https:",
    "connect-src 'self' https://api.stripe.com https://www.google-analytics.com",
    "frame-src https://js.stripe.com"
  ].join('; ');
  
  res.setHeader('Content-Security-Policy', csp);
  
  // Strict Transport Security (HTTPS only)
  if (req.secure || req.get('X-Forwarded-Proto') === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
  
  next();
};

// CORS preflight handler
const handlePreflight = (req, res, next) => {
  if (req.method === 'OPTIONS') {
    // Handle preflight request
    res.status(200).end();
    return;
  }
  next();
};

// CORS logging middleware
const corsLogger = (req, res, next) => {
  const origin = req.get('Origin');
  const method = req.method;
  const path = req.path;
  
  if (origin && process.env.NODE_ENV === 'development') {
    console.log(`CORS: ${method} ${path} from ${origin}`);
  }
  
  next();
};

// Validate origin against whitelist
const validateOrigin = (origin) => {
  const allowedOrigins = getAllowedOrigins();
  return allowedOrigins.includes(origin);
};

// Get CORS configuration for debugging
const getCorsConfig = () => {
  return {
    allowedOrigins: getAllowedOrigins(),
    methods: corsOptions.methods,
    allowedHeaders: corsOptions.allowedHeaders,
    exposedHeaders: corsOptions.exposedHeaders,
    credentials: corsOptions.credentials,
    maxAge: corsOptions.maxAge
  };
};

// CORS health check
const corsHealthCheck = (req, res) => {
  const origin = req.get('Origin');
  const isAllowed = origin ? validateOrigin(origin) : true;
  
  res.json({
    cors: {
      status: 'ok',
      origin: origin || 'none',
      allowed: isAllowed,
      config: getCorsConfig()
    }
  });
};

module.exports = {
  // Main CORS middleware
  corsMiddleware,
  
  // Specialized CORS middleware
  adminCorsMiddleware,
  apiCorsMiddleware,
  publicCorsMiddleware,
  webhookCorsMiddleware,
  dynamicCors,
  
  // Additional middleware
  corsErrorHandler,
  securityHeaders,
  handlePreflight,
  corsLogger,
  
  // Utilities
  validateOrigin,
  getCorsConfig,
  corsHealthCheck,
  getAllowedOrigins,
  
  // Options
  corsOptions,
  adminCorsOptions,
  apiCorsOptions,
  publicCorsOptions,
  webhookCorsOptions
};