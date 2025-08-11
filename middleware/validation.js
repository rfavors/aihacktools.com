const Joi = require('joi');

// Generic validation middleware
const validate = (schema, property = 'body') => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
      allowUnknown: false
    });
    
    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context?.value
      }));
      
      return res.status(400).json({
        success: false,
        message: 'Validation error',
        errors
      });
    }
    
    // Replace the original data with validated data
    req[property] = value;
    next();
  };
};

// Common validation schemas
const schemas = {
  // User schemas
  userRegistration: Joi.object({
    email: Joi.string().email().required().messages({
      'string.email': 'Please provide a valid email address',
      'any.required': 'Email is required'
    }),
    name: Joi.string().min(2).max(100).required().messages({
      'string.min': 'Name must be at least 2 characters long',
      'string.max': 'Name cannot exceed 100 characters',
      'any.required': 'Name is required'
    }),
    password: Joi.string().min(8).pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/).required().messages({
      'string.min': 'Password must be at least 8 characters long',
      'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
      'any.required': 'Password is required'
    }),
    terms_accepted: Joi.boolean().valid(true).required().messages({
      'any.only': 'You must accept the terms and conditions'
    }),
    marketing_consent: Joi.boolean().default(false)
  }),
  
  userLogin: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required(),
    remember_me: Joi.boolean().default(false)
  }),
  
  userUpdate: Joi.object({
    name: Joi.string().min(2).max(100),
    email: Joi.string().email(),
    avatar_url: Joi.string().uri().allow(''),
    notification_preferences: Joi.object({
      email_notifications: Joi.boolean(),
      push_notifications: Joi.boolean(),
      marketing_emails: Joi.boolean(),
      weekly_digest: Joi.boolean(),
      comment_replies: Joi.boolean(),
      new_content: Joi.boolean()
    }),
    privacy_settings: Joi.object({
      profile_visibility: Joi.string().valid('public', 'private'),
      show_email: Joi.boolean(),
      show_activity: Joi.boolean()
    })
  }),
  
  passwordChange: Joi.object({
    current_password: Joi.string().required(),
    new_password: Joi.string().min(8).pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/).required(),
    confirm_password: Joi.string().valid(Joi.ref('new_password')).required().messages({
      'any.only': 'Passwords do not match'
    })
  }),
  
  passwordReset: Joi.object({
    email: Joi.string().email().required()
  }),
  
  passwordResetConfirm: Joi.object({
    token: Joi.string().required(),
    password: Joi.string().min(8).pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/).required(),
    confirm_password: Joi.string().valid(Joi.ref('password')).required()
  }),
  
  // Profile schemas
  profileUpdate: Joi.object({
    handle: Joi.string().alphanum().min(3).max(30).lowercase(),
    bio: Joi.string().max(500).allow(''),
    location: Joi.string().max(100).allow(''),
    website: Joi.string().uri().allow(''),
    links: Joi.object({
      twitter: Joi.string().allow(''),
      linkedin: Joi.string().allow(''),
      github: Joi.string().allow(''),
      youtube: Joi.string().allow(''),
      instagram: Joi.string().allow('')
    }),
    skills: Joi.array().items(Joi.string().max(50)).max(20),
    interests: Joi.array().items(Joi.string().max(50)).max(20),
    experience_level: Joi.string().valid('beginner', 'intermediate', 'advanced', 'expert')
  }),
  
  // Content schemas
  contentCreate: Joi.object({
    type: Joi.string().valid('solution', 'prompt', 'tool', 'hustle', 'blog').required(),
    title: Joi.string().min(5).max(200).required(),
    excerpt: Joi.string().max(500),
    body_md: Joi.string().required(),
    tags: Joi.array().items(Joi.string().max(50)).min(1).max(10).required(),
    category: Joi.string().max(50).required(),
    difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced'),
    hero_image_url: Joi.string().uri().allow(''),
    assets: Joi.object({
      downloads: Joi.array().items(Joi.object({
        name: Joi.string().required(),
        url: Joi.string().uri().required(),
        type: Joi.string().required(),
        size: Joi.number().positive()
      })),
      links: Joi.array().items(Joi.object({
        name: Joi.string().required(),
        url: Joi.string().uri().required(),
        description: Joi.string()
      }))
    }),
    seo: Joi.object({
      meta_title: Joi.string().max(60),
      meta_description: Joi.string().max(160),
      keywords: Joi.array().items(Joi.string())
    }),
    status: Joi.string().valid('draft', 'published').default('draft')
  }),
  
  contentUpdate: Joi.object({
    title: Joi.string().min(5).max(200),
    excerpt: Joi.string().max(500),
    body_md: Joi.string(),
    tags: Joi.array().items(Joi.string().max(50)).min(1).max(10),
    category: Joi.string().max(50),
    difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced'),
    hero_image_url: Joi.string().uri().allow(''),
    assets: Joi.object({
      downloads: Joi.array().items(Joi.object({
        name: Joi.string().required(),
        url: Joi.string().uri().required(),
        type: Joi.string().required(),
        size: Joi.number().positive()
      })),
      links: Joi.array().items(Joi.object({
        name: Joi.string().required(),
        url: Joi.string().uri().required(),
        description: Joi.string()
      }))
    }),
    seo: Joi.object({
      meta_title: Joi.string().max(60),
      meta_description: Joi.string().max(160),
      keywords: Joi.array().items(Joi.string())
    }),
    status: Joi.string().valid('draft', 'published')
  }),
  
  // Comment schemas
  commentCreate: Joi.object({
    body_md: Joi.string().min(1).max(2000).required(),
    parent_id: Joi.number().integer().positive().allow(null),
    media_urls: Joi.array().items(Joi.string().uri()).max(5)
  }),
  
  commentUpdate: Joi.object({
    body_md: Joi.string().min(1).max(2000).required()
  }),
  
  // Community post schemas
  communityPostCreate: Joi.object({
    title: Joi.string().min(5).max(200).required(),
    body_md: Joi.string().min(10).required(),
    media_urls: Joi.array().items(Joi.string().uri()).max(10),
    youtube_url: Joi.string().uri().allow(''),
    tags: Joi.array().items(Joi.string().max(50)).max(10),
    category: Joi.string().max(50)
  }),
  
  communityPostUpdate: Joi.object({
    title: Joi.string().min(5).max(200),
    body_md: Joi.string().min(10),
    media_urls: Joi.array().items(Joi.string().uri()).max(10),
    youtube_url: Joi.string().uri().allow(''),
    tags: Joi.array().items(Joi.string().max(50)).max(10),
    category: Joi.string().max(50)
  }),
  
  // Reaction schemas
  reactionCreate: Joi.object({
    emoji: Joi.string().valid('like', 'heart', 'fire', 'clap', 'lightbulb', 'rocket', 'eyes', 'thinking').required(),
    intensity: Joi.number().integer().min(1).max(5).default(1)
  }),
  
  // Flag schemas
  flagCreate: Joi.object({
    reason: Joi.string().valid('spam', 'harassment', 'inappropriate', 'copyright', 'misinformation', 'other').required(),
    description: Joi.string().max(500).required()
  }),
  
  // Search schemas

  
  // Upload schemas
  uploadMetadata: Joi.object({
    alt_text: Joi.string().max(200),
    caption: Joi.string().max(500),
    tags: Joi.array().items(Joi.string().max(50)).max(10),
    visibility: Joi.string().valid('public', 'private').default('public')
  }),
  
  // Automation job schemas
  jobCreate: Joi.object({
    job_type: Joi.string().valid('blog_publish', 'image_generation', 'email_notification', 'skool_member_sync', 'content_indexing', 'backup').required(),
    priority: Joi.string().valid('low', 'normal', 'high', 'urgent').default('normal'),
    payload: Joi.object().required(),
    scheduled_for: Joi.date().iso().min('now'),
    webhook_url: Joi.string().uri()
  }),
  
  // Admin schemas
  userRoleUpdate: Joi.object({
    role: Joi.string().valid('guest', 'user_paid', 'skool_member', 'moderator', 'admin').required()
  }),
  
  planCreate: Joi.object({
    name: Joi.string().required(),
    slug: Joi.string().alphanum().lowercase().required(),
    price_cents: Joi.number().integer().min(0).required(),
    currency: Joi.string().length(3).uppercase().default('USD'),
    interval: Joi.string().valid('month', 'year').required(),
    stripe_price_id: Joi.string(),
    benefits: Joi.array().items(Joi.string()),
    features: Joi.object(),
    limits: Joi.object(),
    is_active: Joi.boolean().default(true)
  }),
  
  planUpdate: Joi.object({
    name: Joi.string(),
    price_cents: Joi.number().integer().min(0),
    benefits: Joi.array().items(Joi.string()),
    features: Joi.object(),
    limits: Joi.object(),
    is_active: Joi.boolean()
  })
};

// Query parameter validation schemas
const querySchemas = {
  search: Joi.object({
    q: Joi.string().min(1).max(200).required(),
    type: Joi.array().items(Joi.string().valid('solution', 'prompt', 'tool', 'hustle', 'blog', 'post')),
    category: Joi.array().items(Joi.string()),
    tags: Joi.array().items(Joi.string()),
    difficulty: Joi.array().items(Joi.string().valid('beginner', 'intermediate', 'advanced')),
    sort: Joi.string().valid('relevance', 'date', 'popularity', 'views', 'likes').default('relevance'),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(20)
  }),

  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    sort: Joi.string(),
    order: Joi.string().valid('asc', 'desc').default('desc')
  }),
  
  contentFilters: Joi.object({
    type: Joi.string().valid('solution', 'prompt', 'tool', 'hustle', 'blog'),
    category: Joi.string(),
    tags: Joi.alternatives().try(
      Joi.string(),
      Joi.array().items(Joi.string())
    ),
    difficulty: Joi.string().valid('beginner', 'intermediate', 'advanced'),
    status: Joi.string().valid('draft', 'published'),
    author: Joi.string(),
    featured: Joi.boolean(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(20),
    sort: Joi.string().valid('created_at', 'updated_at', 'views', 'likes', 'title').default('created_at'),
    order: Joi.string().valid('asc', 'desc').default('desc')
  }),
  
  commentFilters: Joi.object({
    status: Joi.string().valid('visible', 'hidden', 'flagged'),
    parent_id: Joi.number().integer().positive().allow(null),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    sort: Joi.string().valid('created_at', 'likes').default('created_at'),
    order: Joi.string().valid('asc', 'desc').default('asc')
  })
};

// Validation middleware factory functions
const validateBody = (schemaName) => {
  if (!schemas[schemaName]) {
    throw new Error(`Schema '${schemaName}' not found`);
  }
  return validate(schemas[schemaName], 'body');
};

const validateQuery = (schemaName) => {
  if (!querySchemas[schemaName]) {
    throw new Error(`Query schema '${schemaName}' not found`);
  }
  return validate(querySchemas[schemaName], 'query');
};

const validateParams = (schema) => {
  return validate(schema, 'params');
};

// Common parameter schemas
const paramSchemas = {
  id: Joi.object({
    id: Joi.number().integer().positive().required()
  }),
  
  slug: Joi.object({
    slug: Joi.string().required()
  }),
  
  contentId: Joi.object({
    contentId: Joi.number().integer().positive().required()
  }),
  
  commentId: Joi.object({
    commentId: Joi.number().integer().positive().required()
  }),
  
  userId: Joi.object({
    userId: Joi.number().integer().positive().required()
  })
};

// File upload validation
const validateFileUpload = (options = {}) => {
  const {
    maxSize = 10 * 1024 * 1024, // 10MB default
    allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    required = false
  } = options;
  
  return (req, res, next) => {
    if (!req.file && required) {
      return res.status(400).json({
        success: false,
        message: 'File upload is required'
      });
    }
    
    if (!req.file && !required) {
      return next();
    }
    
    if (req.file.size > maxSize) {
      return res.status(400).json({
        success: false,
        message: `File size exceeds limit of ${Math.round(maxSize / 1024 / 1024)}MB`
      });
    }
    
    if (!allowedTypes.includes(req.file.mimetype)) {
      return res.status(400).json({
        success: false,
        message: `File type not allowed. Allowed types: ${allowedTypes.join(', ')}`
      });
    }
    
    next();
  };
};

// Sanitize HTML content
const sanitizeHtml = require('dompurify');
const { JSDOM } = require('jsdom');

const window = new JSDOM('').window;
const DOMPurify = sanitizeHtml(window);

const sanitizeContent = (req, res, next) => {
  if (req.body.body_md) {
    // Basic sanitization for markdown - remove script tags and dangerous content
    req.body.body_md = req.body.body_md
      .replace(/<script[^>]*>.*?<\/script>/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+\s*=/gi, '');
  }
  
  if (req.body.body_html) {
    req.body.body_html = DOMPurify.sanitize(req.body.body_html);
  }
  
  next();
};

module.exports = {
  validate,
  validateBody,
  validateQuery,
  validateParams,
  validateFileUpload,
  sanitizeContent,
  schemas,
  querySchemas,
  paramSchemas
};