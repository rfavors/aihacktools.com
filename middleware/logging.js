const winston = require('winston');
const morgan = require('morgan');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

// Ensure logs directory exists
const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Winston logger configuration
const logFormat = winston.format.combine(
  winston.format.timestamp({
    format: 'YYYY-MM-DD HH:mm:ss'
  }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Create Winston logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: logFormat,
  defaultMeta: {
    service: 'aihacktools-api',
    version: process.env.npm_package_version || '1.0.0'
  },
  transports: [
    // Error log file
    new winston.transports.File({
      filename: path.join(logsDir, 'error.log'),
      level: 'error',
      maxsize: 10485760, // 10MB
      maxFiles: 5,
      tailable: true
    }),
    
    // Combined log file
    new winston.transports.File({
      filename: path.join(logsDir, 'combined.log'),
      maxsize: 10485760, // 10MB
      maxFiles: 10,
      tailable: true
    }),
    
    // Console output
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    })
  ],
  
  // Handle uncaught exceptions
  exceptionHandlers: [
    new winston.transports.File({
      filename: path.join(logsDir, 'exceptions.log')
    })
  ],
  
  // Handle unhandled promise rejections
  rejectionHandlers: [
    new winston.transports.File({
      filename: path.join(logsDir, 'rejections.log')
    })
  ]
});

// Add request ID middleware
const requestId = (req, res, next) => {
  req.id = uuidv4();
  res.setHeader('X-Request-ID', req.id);
  next();
};

// Custom Morgan token for request ID
morgan.token('id', (req) => req.id);

// Custom Morgan token for user ID
morgan.token('user', (req) => req.user?.id || 'anonymous');

// Custom Morgan token for response time in ms
morgan.token('response-time-ms', (req, res) => {
  if (!req._startAt || !res._startAt) {
    return '-';
  }
  
  const ms = (res._startAt[0] - req._startAt[0]) * 1000 +
             (res._startAt[1] - req._startAt[1]) * 1e-6;
  
  return ms.toFixed(3);
});

// Custom Morgan token for request size
morgan.token('req-size', (req) => {
  const size = req.get('content-length');
  return size ? `${size}b` : '-';
});

// Custom Morgan token for response size
morgan.token('res-size', (req, res) => {
  const size = res.get('content-length');
  return size ? `${size}b` : '-';
});

// Morgan format for development
const devFormat = '[:id] :method :url :status :response-time-ms ms - :res[content-length]';

// Morgan format for production
const prodFormat = JSON.stringify({
  id: ':id',
  method: ':method',
  url: ':url',
  status: ':status',
  responseTime: ':response-time-ms',
  contentLength: ':res[content-length]',
  userAgent: ':user-agent',
  ip: ':remote-addr',
  user: ':user',
  timestamp: ':date[iso]'
});

// Create Morgan middleware
const httpLogger = morgan(
  process.env.NODE_ENV === 'production' ? prodFormat : devFormat,
  {
    stream: {
      write: (message) => {
        // Parse JSON message in production
        if (process.env.NODE_ENV === 'production') {
          try {
            const logData = JSON.parse(message.trim());
            logger.info('HTTP Request', logData);
          } catch (error) {
            logger.info(message.trim());
          }
        } else {
          logger.info(message.trim());
        }
      }
    },
    skip: (req, res) => {
      // Skip logging for health checks and static assets
      return req.url === '/health' || 
             req.url === '/favicon.ico' ||
             req.url.startsWith('/static/');
    }
  }
);

// Request/Response logging middleware
const requestLogger = (req, res, next) => {
  const startTime = Date.now();
  
  // Log request
  logger.info('Incoming Request', {
    id: req.id,
    method: req.method,
    url: req.url,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    contentType: req.get('Content-Type'),
    contentLength: req.get('Content-Length'),
    user: req.user?.id,
    query: Object.keys(req.query).length > 0 ? req.query : undefined,
    timestamp: new Date().toISOString()
  });
  
  // Capture response
  const originalSend = res.send;
  res.send = function(data) {
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    // Log response
    logger.info('Outgoing Response', {
      id: req.id,
      method: req.method,
      url: req.url,
      status: res.statusCode,
      duration: `${duration}ms`,
      contentLength: res.get('Content-Length'),
      user: req.user?.id,
      timestamp: new Date().toISOString()
    });
    
    // Call original send
    originalSend.call(this, data);
  };
  
  next();
};

// Error logging middleware
const errorLogger = (err, req, res, next) => {
  logger.error('Request Error', {
    id: req.id,
    method: req.method,
    url: req.url,
    ip: req.ip,
    user: req.user?.id,
    error: {
      name: err.name,
      message: err.message,
      stack: err.stack,
      code: err.code,
      statusCode: err.statusCode
    },
    timestamp: new Date().toISOString()
  });
  
  next(err);
};

// Security event logger
const securityLogger = {
  logFailedAuth: (req, reason, email = null) => {
    logger.warn('Authentication Failed', {
      id: req.id,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      email,
      reason,
      timestamp: new Date().toISOString()
    });
  },
  
  logSuspiciousActivity: (req, activity, details = {}) => {
    logger.warn('Suspicious Activity', {
      id: req.id,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      user: req.user?.id,
      activity,
      details,
      timestamp: new Date().toISOString()
    });
  },
  
  logRateLimitExceeded: (req, limit, current) => {
    logger.warn('Rate Limit Exceeded', {
      id: req.id,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      user: req.user?.id,
      limit,
      current,
      timestamp: new Date().toISOString()
    });
  },
  
  logUnauthorizedAccess: (req, resource, action) => {
    logger.warn('Unauthorized Access Attempt', {
      id: req.id,
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      user: req.user?.id,
      resource,
      action,
      timestamp: new Date().toISOString()
    });
  }
};

// Business event logger
const businessLogger = {
  logUserRegistration: (user) => {
    logger.info('User Registration', {
      userId: user.id,
      email: user.email,
      role: user.role,
      timestamp: new Date().toISOString()
    });
  },
  
  logSubscription: (user, plan, action) => {
    logger.info('Subscription Event', {
      userId: user.id,
      email: user.email,
      plan: plan.name,
      action, // 'created', 'updated', 'canceled'
      timestamp: new Date().toISOString()
    });
  },
  
  logContentCreation: (user, content) => {
    logger.info('Content Created', {
      userId: user.id,
      contentId: content.id,
      type: content.type,
      title: content.title,
      timestamp: new Date().toISOString()
    });
  },
  
  logDownload: (user, upload) => {
    logger.info('File Downloaded', {
      userId: user?.id,
      uploadId: upload.id,
      filename: upload.filename,
      size: upload.size_bytes,
      timestamp: new Date().toISOString()
    });
  },
  
  logPayment: (user, amount, currency, status) => {
    logger.info('Payment Event', {
      userId: user.id,
      amount,
      currency,
      status,
      timestamp: new Date().toISOString()
    });
  }
};

// Performance monitoring middleware
const performanceLogger = (req, res, next) => {
  const startTime = process.hrtime.bigint();
  const startMemory = process.memoryUsage();
  
  res.on('finish', () => {
    const endTime = process.hrtime.bigint();
    const endMemory = process.memoryUsage();
    const duration = Number(endTime - startTime) / 1000000; // Convert to milliseconds
    
    const memoryDiff = {
      rss: endMemory.rss - startMemory.rss,
      heapUsed: endMemory.heapUsed - startMemory.heapUsed,
      heapTotal: endMemory.heapTotal - startMemory.heapTotal
    };
    
    // Log slow requests
    if (duration > 1000) { // Requests taking more than 1 second
      logger.warn('Slow Request', {
        id: req.id,
        method: req.method,
        url: req.url,
        duration: `${duration.toFixed(2)}ms`,
        memoryDiff,
        user: req.user?.id,
        timestamp: new Date().toISOString()
      });
    }
  });
  
  next();
};

// Database query logger
const dbLogger = {
  logQuery: (sql, duration, error = null) => {
    const logData = {
      sql: sql.substring(0, 500), // Truncate long queries
      duration: `${duration}ms`,
      timestamp: new Date().toISOString()
    };
    
    if (error) {
      logger.error('Database Query Error', {
        ...logData,
        error: error.message
      });
    } else if (duration > 1000) {
      logger.warn('Slow Database Query', logData);
    } else {
      logger.debug('Database Query', logData);
    }
  },
  
  logConnection: (event, details = {}) => {
    logger.info('Database Connection', {
      event, // 'connected', 'disconnected', 'error'
      details,
      timestamp: new Date().toISOString()
    });
  }
};

// API usage logger
const apiLogger = {
  logApiCall: (req, endpoint, success, responseTime) => {
    logger.info('API Call', {
      id: req.id,
      endpoint,
      success,
      responseTime,
      user: req.user?.id,
      ip: req.ip,
      timestamp: new Date().toISOString()
    });
  },
  
  logApiError: (req, endpoint, error) => {
    logger.error('API Error', {
      id: req.id,
      endpoint,
      error: error.message,
      user: req.user?.id,
      ip: req.ip,
      timestamp: new Date().toISOString()
    });
  }
};

// Log cleanup utility
const cleanupLogs = () => {
  const maxAge = 30 * 24 * 60 * 60 * 1000; // 30 days
  const now = Date.now();
  
  fs.readdir(logsDir, (err, files) => {
    if (err) {
      logger.error('Error reading logs directory', { error: err.message });
      return;
    }
    
    files.forEach(file => {
      const filePath = path.join(logsDir, file);
      
      fs.stat(filePath, (err, stats) => {
        if (err) return;
        
        if (now - stats.mtime.getTime() > maxAge) {
          fs.unlink(filePath, (err) => {
            if (err) {
              logger.error('Error deleting old log file', {
                file,
                error: err.message
              });
            } else {
              logger.info('Deleted old log file', { file });
            }
          });
        }
      });
    });
  });
};

// Schedule log cleanup (run daily)
setInterval(cleanupLogs, 24 * 60 * 60 * 1000);

// Export logger and middleware
module.exports = {
  logger,
  requestId,
  httpLogger,
  requestLogger,
  errorLogger,
  performanceLogger,
  securityLogger,
  businessLogger,
  dbLogger,
  apiLogger,
  cleanupLogs
};