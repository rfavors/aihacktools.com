const rateLimit = require('express-rate-limit');
const { RateLimitError } = require('./errorHandler');

// No Redis for now - using in-memory store
let redisClient = null;

// Custom rate limit handler
const rateLimitHandler = (req, res, next) => {
  const retryAfter = Math.round(req.rateLimit.resetTime / 1000) || 60;
  
  const error = new RateLimitError(
    'Too many requests, please try again later',
    retryAfter
  );
  
  res.status(429).json({
    success: false,
    message: error.message,
    code: 'RATE_LIMIT_EXCEEDED',
    retry_after: retryAfter,
    limit: req.rateLimit.limit,
    remaining: req.rateLimit.remaining,
    reset: new Date(req.rateLimit.resetTime)
  });
};

// Skip rate limiting for certain conditions
const skipSuccessfulRequests = (req, res) => {
  return res.statusCode < 400;
};

const skipFailedRequests = (req, res) => {
  return res.statusCode >= 400;
};

// Key generator functions
const generateKey = (req) => {
  // Use user ID if authenticated, otherwise IP
  if (req.user) {
    return `user:${req.user.id}`;
  }
  return `ip:${req.ip}`;
};

const generateApiKey = (req) => {
  const apiKey = req.headers['x-api-key'];
  if (apiKey) {
    return `api:${apiKey}`;
  }
  return generateKey(req);
};

// Rate limit configurations
const rateLimitConfigs = {
  // General API rate limiting
  general: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP/user to 100 requests per windowMs
    message: 'Too many requests from this IP/user, please try again later',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: generateKey,
    handler: rateLimitHandler,
    skip: skipSuccessfulRequests
  },
  
  // Strict rate limiting for authentication endpoints
  auth: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // limit each IP to 5 requests per windowMs
    message: 'Too many authentication attempts, please try again later',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `auth:${req.ip}`,
    handler: rateLimitHandler,
    skipSuccessfulRequests: false
  },
  
  // Password reset rate limiting
  passwordReset: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 3, // limit each IP to 3 password reset requests per hour
    message: 'Too many password reset attempts, please try again later',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `pwd-reset:${req.ip}`,
    handler: rateLimitHandler
  },
  
  // Search rate limiting
  search: {
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 30, // limit each user to 30 search requests per minute
    message: 'Too many search requests, please slow down',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: generateKey,
    handler: rateLimitHandler
  },
  
  // Upload rate limiting
  upload: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 20, // limit each user to 20 uploads per hour
    message: 'Too many upload requests, please try again later',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: generateKey,
    handler: rateLimitHandler
  },
  
  // Comment/post creation rate limiting
  content: {
    windowMs: 10 * 60 * 1000, // 10 minutes
    max: 10, // limit each user to 10 content creations per 10 minutes
    message: 'Too many content submissions, please slow down',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: generateKey,
    handler: rateLimitHandler
  },
  
  // API key rate limiting (higher limits)
  api: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 1000, // limit each API key to 1000 requests per 15 minutes
    message: 'API rate limit exceeded',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: generateApiKey,
    handler: rateLimitHandler
  },
  
  // Admin operations (lower limits for safety)
  admin: {
    windowMs: 5 * 60 * 1000, // 5 minutes
    max: 50, // limit admin operations
    message: 'Too many admin operations, please slow down',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: generateKey,
    handler: rateLimitHandler
  },
  
  // Email sending rate limiting
  email: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 5, // limit each user to 5 emails per hour
    message: 'Too many email requests, please try again later',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: generateKey,
    handler: rateLimitHandler
  },
  
  // Download rate limiting
  download: {
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 100, // limit each user to 100 downloads per hour
    message: 'Too many download requests, please try again later',
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: generateKey,
    handler: rateLimitHandler,
    skip: (req, res) => {
      // Skip rate limiting for successful downloads by paid users
      return res.statusCode === 200 && req.user?.hasAccess();
    }
  }
};

// Add Redis store if available
if (redisClient) {
  Object.keys(rateLimitConfigs).forEach(key => {
    rateLimitConfigs[key].store = new RedisStore({
      sendCommand: (...args) => redisClient.call(...args),
      prefix: `rl:${key}:`
    });
  });
}

// Create rate limiters
const rateLimiters = {};
Object.keys(rateLimitConfigs).forEach(key => {
  rateLimiters[key] = rateLimit(rateLimitConfigs[key]);
});

// Dynamic rate limiter based on user role
const dynamicRateLimit = (req, res, next) => {
  let limiter;
  
  // API key requests get higher limits
  if (req.headers['x-api-key']) {
    limiter = rateLimiters.api;
  }
  // Admin users get special limits
  else if (req.user?.isAdmin()) {
    limiter = rateLimiters.admin;
  }
  // Paid users get higher general limits
  else if (req.user?.hasAccess()) {
    const config = { ...rateLimitConfigs.general };
    config.max = 200; // Double the limit for paid users
    limiter = rateLimit(config);
  }
  // Default rate limiting
  else {
    limiter = rateLimiters.general;
  }
  
  limiter(req, res, next);
};

// Burst rate limiter for high-frequency operations
const burstRateLimit = rateLimit({
  windowMs: 1000, // 1 second
  max: 10, // limit each user to 10 requests per second
  message: 'Too many requests per second, please slow down',
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: generateKey,
  handler: rateLimitHandler
  // Using default in-memory store
});

// Custom rate limiter factory
const createRateLimit = (options = {}) => {
  const defaultOptions = {
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: generateKey,
    handler: rateLimitHandler
  };
  
  const config = { ...defaultOptions, ...options };
  
  if (redisClient && !config.store) {
    config.store = new RedisStore({
      sendCommand: (...args) => redisClient.call(...args),
      prefix: `rl:custom:${Date.now()}:`
    });
  }
  
  return rateLimit(config);
};

// Rate limit bypass for trusted IPs
const trustedIPs = (process.env.TRUSTED_IPS || '').split(',').filter(Boolean);

const bypassRateLimit = (req, res, next) => {
  if (trustedIPs.includes(req.ip)) {
    return next();
  }
  
  // Continue with normal rate limiting
  next();
};

// Rate limit info middleware
const rateLimitInfo = (req, res, next) => {
  // Add rate limit info to response headers
  res.on('finish', () => {
    if (req.rateLimit) {
      res.set({
        'X-RateLimit-Limit': req.rateLimit.limit,
        'X-RateLimit-Remaining': req.rateLimit.remaining,
        'X-RateLimit-Reset': new Date(req.rateLimit.resetTime).toISOString()
      });
    }
  });
  
  next();
};

// Progressive rate limiting based on user behavior
const progressiveRateLimit = (req, res, next) => {
  const key = generateKey(req);
  const now = Date.now();
  
  // This would typically use Redis or a database to track user behavior
  // For now, we'll use a simple in-memory approach
  if (!progressiveRateLimit.userBehavior) {
    progressiveRateLimit.userBehavior = new Map();
  }
  
  const userBehavior = progressiveRateLimit.userBehavior.get(key) || {
    violations: 0,
    lastViolation: 0,
    multiplier: 1
  };
  
  // Increase rate limit strictness based on past violations
  const baseLimit = 100;
  const adjustedLimit = Math.max(10, Math.floor(baseLimit / userBehavior.multiplier));
  
  const limiter = createRateLimit({
    max: adjustedLimit,
    keyGenerator: () => key,
    onLimitReached: (req, res, options) => {
      userBehavior.violations++;
      userBehavior.lastViolation = now;
      userBehavior.multiplier = Math.min(10, userBehavior.multiplier * 1.5);
      progressiveRateLimit.userBehavior.set(key, userBehavior);
    }
  });
  
  // Reset multiplier if user has been good for a while
  if (now - userBehavior.lastViolation > 60 * 60 * 1000) { // 1 hour
    userBehavior.multiplier = Math.max(1, userBehavior.multiplier * 0.9);
    progressiveRateLimit.userBehavior.set(key, userBehavior);
  }
  
  limiter(req, res, next);
};

// Clean up old rate limit data periodically
if (redisClient) {
  setInterval(async () => {
    try {
      const keys = await redisClient.keys('rl:*');
      const expiredKeys = [];
      
      for (const key of keys) {
        const ttl = await redisClient.ttl(key);
        if (ttl === -1) { // No expiration set
          expiredKeys.push(key);
        }
      }
      
      if (expiredKeys.length > 0) {
        await redisClient.del(...expiredKeys);
        console.log(`Cleaned up ${expiredKeys.length} expired rate limit keys`);
      }
    } catch (error) {
      console.error('Error cleaning up rate limit data:', error);
    }
  }, 60 * 60 * 1000); // Run every hour
}

module.exports = {
  // Individual rate limiters
  general: rateLimiters.general,
  auth: rateLimiters.auth,
  passwordReset: rateLimiters.passwordReset,
  search: rateLimiters.search,
  upload: rateLimiters.upload,
  content: rateLimiters.content,
  api: rateLimiters.api,
  admin: rateLimiters.admin,
  email: rateLimiters.email,
  download: rateLimiters.download,
  
  // Special rate limiters
  dynamicRateLimit,
  burstRateLimit,
  progressiveRateLimit,
  
  // Utilities
  createRateLimit,
  bypassRateLimit,
  rateLimitInfo,
  
  // Configurations
  rateLimitConfigs,
  
  // Redis client (for external use)
  redisClient
};