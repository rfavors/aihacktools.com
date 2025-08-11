// Import all middleware modules
const auth = require('./auth');
const validation = require('./validation');
const errorHandler = require('./errorHandler');
const rateLimit = require('./rateLimit');
const cors = require('./cors');
const logging = require('./logging');

// Export all middleware
module.exports = {
  // Authentication & Authorization
  auth: {
    authenticateToken: auth.authenticateToken,
    optionalAuth: auth.optionalAuth,
    requireRole: auth.requireRole,
    requirePaidAccess: auth.requirePaidAccess,
    requireModerator: auth.requireModerator,
    requireAdmin: auth.requireAdmin,
    requireOwnershipOrModerator: auth.requireOwnershipOrModerator,
    authRateLimit: auth.authRateLimit,
    requireOnboarding: auth.requireOnboarding,
    requireEmailVerification: auth.requireEmailVerification,
    authenticateApiKey: auth.authenticateApiKey,
    authenticateFlexible: auth.authenticateFlexible,
    generateToken: auth.generateToken,
    generateRefreshToken: auth.generateRefreshToken,
    verifyRefreshToken: auth.verifyRefreshToken
  },
  
  // Validation
  validation: {
    validate: validation.validate,
    validateBody: validation.validateBody,
    validateQuery: validation.validateQuery,
    validateParams: validation.validateParams,
    validateFileUpload: validation.validateFileUpload,
    sanitizeContent: validation.sanitizeContent,
    schemas: validation.schemas,
    querySchemas: validation.querySchemas,
    paramSchemas: validation.paramSchemas
  },
  
  // Error Handling
  errors: {
    AppError: errorHandler.AppError,
    ValidationError: errorHandler.ValidationError,
    AuthenticationError: errorHandler.AuthenticationError,
    AuthorizationError: errorHandler.AuthorizationError,
    NotFoundError: errorHandler.NotFoundError,
    ConflictError: errorHandler.ConflictError,
    RateLimitError: errorHandler.RateLimitError,
    PaymentRequiredError: errorHandler.PaymentRequiredError,
    ServiceUnavailableError: errorHandler.ServiceUnavailableError,
    errorHandler: errorHandler.errorHandler,
    notFoundHandler: errorHandler.notFoundHandler,
    asyncHandler: errorHandler.asyncHandler,
    logError: errorHandler.logError,
    sendErrorResponse: errorHandler.sendErrorResponse,
    formatValidationErrors: errorHandler.formatValidationErrors,
    handleDatabaseError: errorHandler.handleDatabaseError,
    formatApiError: errorHandler.formatApiError,
    healthCheckError: errorHandler.healthCheckError
  },
  
  // Rate Limiting
  rateLimit: {
    general: rateLimit.general,
    auth: rateLimit.auth,
    passwordReset: rateLimit.passwordReset,
    search: rateLimit.search,
    upload: rateLimit.upload,
    content: rateLimit.content,
    api: rateLimit.api,
    admin: rateLimit.admin,
    email: rateLimit.email,
    download: rateLimit.download,
    dynamicRateLimit: rateLimit.dynamicRateLimit,
    burstRateLimit: rateLimit.burstRateLimit,
    progressiveRateLimit: rateLimit.progressiveRateLimit,
    createRateLimit: rateLimit.createRateLimit,
    bypassRateLimit: rateLimit.bypassRateLimit,
    rateLimitInfo: rateLimit.rateLimitInfo,
    rateLimitConfigs: rateLimit.rateLimitConfigs,
    redisClient: rateLimit.redisClient
  },
  
  // CORS
  cors: {
    corsMiddleware: cors.corsMiddleware,
    adminCorsMiddleware: cors.adminCorsMiddleware,
    apiCorsMiddleware: cors.apiCorsMiddleware,
    publicCorsMiddleware: cors.publicCorsMiddleware,
    webhookCorsMiddleware: cors.webhookCorsMiddleware,
    dynamicCors: cors.dynamicCors,
    corsErrorHandler: cors.corsErrorHandler,
    securityHeaders: cors.securityHeaders,
    handlePreflight: cors.handlePreflight,
    corsLogger: cors.corsLogger,
    validateOrigin: cors.validateOrigin,
    getCorsConfig: cors.getCorsConfig,
    corsHealthCheck: cors.corsHealthCheck,
    getAllowedOrigins: cors.getAllowedOrigins,
    corsOptions: cors.corsOptions,
    adminCorsOptions: cors.adminCorsOptions,
    apiCorsOptions: cors.apiCorsOptions,
    publicCorsOptions: cors.publicCorsOptions,
    webhookCorsOptions: cors.webhookCorsOptions
  },
  
  // Logging
  logging: {
    logger: logging.logger,
    requestId: logging.requestId,
    httpLogger: logging.httpLogger,
    requestLogger: logging.requestLogger,
    errorLogger: logging.errorLogger,
    performanceLogger: logging.performanceLogger,
    securityLogger: logging.securityLogger,
    businessLogger: logging.businessLogger,
    dbLogger: logging.dbLogger,
    apiLogger: logging.apiLogger,
    cleanupLogs: logging.cleanupLogs
  }
};

// Common middleware combinations
module.exports.common = {
  // Basic middleware stack for all routes
  basic: [
    logging.requestId,
    cors.corsMiddleware,
    cors.securityHeaders,
    logging.httpLogger,
    logging.performanceLogger
  ],
  
  // Public API middleware stack
  publicApi: [
    logging.requestId,
    cors.apiCorsMiddleware,
    cors.securityHeaders,
    logging.httpLogger,
    rateLimit.api,
    auth.optionalAuth
  ],
  
  // Protected API middleware stack
  protectedApi: [
    logging.requestId,
    cors.corsMiddleware,
    cors.securityHeaders,
    logging.httpLogger,
    rateLimit.dynamicRateLimit,
    auth.authenticateToken
  ],
  
  // Admin middleware stack
  admin: [
    logging.requestId,
    cors.adminCorsMiddleware,
    cors.securityHeaders,
    logging.httpLogger,
    rateLimit.admin,
    auth.authenticateToken,
    auth.requireAdmin
  ],
  
  // Webhook middleware stack
  webhook: [
    logging.requestId,
    cors.webhookCorsMiddleware,
    logging.httpLogger,
    rateLimit.createRateLimit({
      windowMs: 1 * 60 * 1000, // 1 minute
      max: 100, // 100 requests per minute
      keyGenerator: (req) => req.ip
    })
  ],
  
  // File upload middleware stack
  upload: [
    logging.requestId,
    cors.corsMiddleware,
    cors.securityHeaders,
    logging.httpLogger,
    rateLimit.upload,
    auth.authenticateToken,
    auth.requirePaidAccess
  ],
  
  // Content creation middleware stack
  contentCreation: [
    logging.requestId,
    cors.corsMiddleware,
    cors.securityHeaders,
    logging.httpLogger,
    rateLimit.content,
    auth.authenticateToken,
    auth.requirePaidAccess,
    validation.sanitizeContent
  ],
  
  // Search middleware stack
  search: [
    logging.requestId,
    cors.corsMiddleware,
    cors.securityHeaders,
    logging.httpLogger,
    rateLimit.search,
    auth.optionalAuth
  ],
  
  // Download middleware stack
  download: [
    logging.requestId,
    cors.corsMiddleware,
    cors.securityHeaders,
    logging.httpLogger,
    rateLimit.download,
    auth.authenticateToken,
    auth.requirePaidAccess
  ],
  
  // Authentication middleware stack
  authentication: [
    logging.requestId,
    cors.corsMiddleware,
    cors.securityHeaders,
    logging.httpLogger,
    rateLimit.auth
  ],
  
  // Error handling middleware (should be last)
  errorHandling: [
    logging.errorLogger,
    errorHandler.errorHandler
  ],
  
  // 404 handler (should be before error handling)
  notFound: [
    errorHandler.notFoundHandler
  ]
};

// Utility functions for applying middleware
module.exports.utils = {
  // Apply middleware stack to router
  applyMiddleware: (router, middlewareStack) => {
    middlewareStack.forEach(middleware => {
      if (Array.isArray(middleware)) {
        router.use(...middleware);
      } else {
        router.use(middleware);
      }
    });
    return router;
  },
  
  // Create middleware stack with custom options
  createStack: (baseStack, additionalMiddleware = []) => {
    return [...baseStack, ...additionalMiddleware];
  },
  
  // Conditional middleware application
  conditionalMiddleware: (condition, middleware) => {
    return (req, res, next) => {
      if (condition(req, res)) {
        return middleware(req, res, next);
      }
      next();
    };
  },
  
  // Environment-specific middleware
  developmentOnly: (middleware) => {
    return module.exports.utils.conditionalMiddleware(
      () => process.env.NODE_ENV === 'development',
      middleware
    );
  },
  
  productionOnly: (middleware) => {
    return module.exports.utils.conditionalMiddleware(
      () => process.env.NODE_ENV === 'production',
      middleware
    );
  },
  
  // Route-specific middleware
  routeSpecific: (routePattern, middleware) => {
    return module.exports.utils.conditionalMiddleware(
      (req) => req.path.match(routePattern),
      middleware
    );
  },
  
  // User role-specific middleware
  roleSpecific: (roles, middleware) => {
    const roleArray = Array.isArray(roles) ? roles : [roles];
    return module.exports.utils.conditionalMiddleware(
      (req) => req.user && roleArray.includes(req.user.role),
      middleware
    );
  }
};

// Middleware configuration helpers
module.exports.config = {
  // Get middleware configuration for environment
  getConfig: (env = process.env.NODE_ENV) => {
    const configs = {
      development: {
        logging: { level: 'debug' },
        rateLimit: { enabled: false },
        cors: { strict: false },
        validation: { strict: false }
      },
      test: {
        logging: { level: 'error' },
        rateLimit: { enabled: false },
        cors: { strict: false },
        validation: { strict: true }
      },
      production: {
        logging: { level: 'info' },
        rateLimit: { enabled: true },
        cors: { strict: true },
        validation: { strict: true }
      }
    };
    
    return configs[env] || configs.production;
  },
  
  // Validate middleware configuration
  validateConfig: (config) => {
    const required = ['logging', 'rateLimit', 'cors', 'validation'];
    const missing = required.filter(key => !config[key]);
    
    if (missing.length > 0) {
      throw new Error(`Missing middleware configuration: ${missing.join(', ')}`);
    }
    
    return true;
  }
};