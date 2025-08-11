const { ValidationError: SequelizeValidationError, UniqueConstraintError, ForeignKeyConstraintError } = require('sequelize');

// Custom error classes
class AppError extends Error {
  constructor(message, statusCode = 500, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

class CustomValidationError extends AppError {
  constructor(message, errors = []) {
    super(message, 400, 'VALIDATION_ERROR');
    this.errors = errors;
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401, 'AUTHENTICATION_ERROR');
  }
}

class AuthorizationError extends AppError {
  constructor(message = 'Insufficient permissions') {
    super(message, 403, 'AUTHORIZATION_ERROR');
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND_ERROR');
  }
}

class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, 409, 'CONFLICT_ERROR');
  }
}

class RateLimitError extends AppError {
  constructor(message = 'Too many requests', retryAfter = null) {
    super(message, 429, 'RATE_LIMIT_ERROR');
    this.retryAfter = retryAfter;
  }
}

class PaymentRequiredError extends AppError {
  constructor(message = 'Payment required') {
    super(message, 402, 'PAYMENT_REQUIRED');
  }
}

class ServiceUnavailableError extends AppError {
  constructor(message = 'Service temporarily unavailable') {
    super(message, 503, 'SERVICE_UNAVAILABLE');
  }
}

// Error handler middleware
const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;
  
  // Log error
  console.error('Error:', {
    message: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?.id,
    timestamp: new Date().toISOString()
  });
  
  // Sequelize validation error
  if (err instanceof SequelizeValidationError) {
    const errors = err.errors.map(error => ({
      field: error.path,
      message: error.message,
      value: error.value
    }));
    
    error = new CustomValidationError('Validation failed', errors);
  }
  
  // Sequelize unique constraint error
  if (err instanceof UniqueConstraintError) {
    const field = err.errors[0]?.path || 'field';
    const message = `${field.charAt(0).toUpperCase() + field.slice(1)} already exists`;
    error = new ConflictError(message);
  }
  
  // Sequelize foreign key constraint error
  if (err instanceof ForeignKeyConstraintError) {
    error = new CustomValidationError('Invalid reference to related resource');
  }
  
  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    error = new AuthenticationError('Invalid token');
  }
  
  if (err.name === 'TokenExpiredError') {
    error = new AuthenticationError('Token expired');
  }
  
  // Multer errors (file upload)
  if (err.code === 'LIMIT_FILE_SIZE') {
    error = new CustomValidationError('File size too large');
  }
  
  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    error = new CustomValidationError('Unexpected file field');
  }
  
  // MongoDB/Database connection errors
  if (err.name === 'MongoError' || err.name === 'SequelizeConnectionError') {
    error = new ServiceUnavailableError('Database connection error');
  }
  
  // Stripe errors
  if (err.type === 'StripeCardError') {
    error = new CustomValidationError(err.message);
  }
  
  if (err.type === 'StripeInvalidRequestError') {
    error = new CustomValidationError('Invalid payment request');
  }
  
  // Default to 500 server error
  if (!error.statusCode) {
    error = new AppError('Internal server error', 500, 'INTERNAL_ERROR');
  }
  
  // Prepare response
  const response = {
    success: false,
    message: error.message,
    code: error.code
  };
  
  // Add additional fields based on error type
  if (error instanceof CustomValidationError && error.errors) {
    response.errors = error.errors;
  }
  
  if (error instanceof RateLimitError && error.retryAfter) {
    response.retry_after = error.retryAfter;
    res.set('Retry-After', error.retryAfter);
  }
  
  if (error instanceof PaymentRequiredError) {
    response.upgrade_required = true;
  }
  
  // Include stack trace in development
  if (process.env.NODE_ENV === 'development') {
    response.stack = err.stack;
  }
  
  // Include request ID if available
  if (req.id) {
    response.request_id = req.id;
  }
  
  res.status(error.statusCode).json(response);
};

// 404 handler for unmatched routes
const notFoundHandler = (req, res, next) => {
  const error = new NotFoundError(`Route ${req.originalUrl} not found`);
  next(error);
};

// Async error wrapper
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Global unhandled promise rejection handler
process.on('unhandledRejection', (err, promise) => {
  console.error('Unhandled Promise Rejection:', err);
  
  // Close server & exit process
  if (process.env.NODE_ENV === 'production') {
    process.exit(1);
  }
});

// Global uncaught exception handler
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  
  // Close server & exit process
  process.exit(1);
});

// Error logging utility
const logError = (error, context = {}) => {
  const errorLog = {
    message: error.message,
    stack: error.stack,
    timestamp: new Date().toISOString(),
    ...context
  };
  
  // In production, you might want to send this to a logging service
  // like Winston, Sentry, or CloudWatch
  console.error('Application Error:', errorLog);
  
  // Example: Send to external logging service
  // if (process.env.NODE_ENV === 'production') {
  //   // Send to Sentry, LogRocket, etc.
  // }
};

// Error response utility
const sendErrorResponse = (res, error, statusCode = 500) => {
  const response = {
    success: false,
    message: error.message || 'Internal server error'
  };
  
  if (process.env.NODE_ENV === 'development') {
    response.stack = error.stack;
  }
  
  res.status(statusCode).json(response);
};

// Validation error formatter
const formatValidationErrors = (errors) => {
  return errors.map(error => ({
    field: error.path?.join('.') || error.field,
    message: error.message,
    value: error.context?.value || error.value
  }));
};

// Database error handler
const handleDatabaseError = (error) => {
  if (error.name === 'SequelizeValidationError') {
    const errors = error.errors.map(err => ({
      field: err.path,
      message: err.message,
      value: err.value
    }));
    return new CustomValidationError('Database validation failed', errors);
  }
  
  if (error.name === 'SequelizeUniqueConstraintError') {
    const field = error.errors[0]?.path || 'field';
    return new ConflictError(`${field} must be unique`);
  }
  
  if (error.name === 'SequelizeForeignKeyConstraintError') {
    return new CustomValidationError('Invalid reference to related resource');
  }
  
  if (error.name === 'SequelizeConnectionError') {
    return new ServiceUnavailableError('Database connection failed');
  }
  
  return new AppError('Database error', 500);
};

// API error response formatter
const formatApiError = (error, req) => {
  const response = {
    success: false,
    message: error.message,
    timestamp: new Date().toISOString(),
    path: req.originalUrl,
    method: req.method
  };
  
  if (error.code) {
    response.code = error.code;
  }
  
  if (error.errors) {
    response.errors = error.errors;
  }
  
  if (req.id) {
    response.request_id = req.id;
  }
  
  return response;
};

// Health check error handler
const healthCheckError = (error) => {
  return {
    status: 'error',
    message: error.message,
    timestamp: new Date().toISOString(),
    checks: {
      database: error.name?.includes('Sequelize') ? 'failed' : 'unknown',
      redis: error.message?.includes('Redis') ? 'failed' : 'unknown',
      external_apis: 'unknown'
    }
  };
};

module.exports = {
  // Error classes
  AppError,
  ValidationError: CustomValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  PaymentRequiredError,
  ServiceUnavailableError,
  
  // Middleware
  errorHandler,
  notFoundHandler,
  asyncHandler,
  
  // Utilities
  logError,
  sendErrorResponse,
  formatValidationErrors,
  handleDatabaseError,
  formatApiError,
  healthCheckError
};