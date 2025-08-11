const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const { marked } = require('marked');
const DOMPurify = require('dompurify');
const { JSDOM } = require('jsdom');

const window = new JSDOM('').window;
const purify = DOMPurify(window);

const Content = sequelize.define('Content', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  type: {
    type: DataTypes.ENUM('solution', 'prompt', 'tool', 'hustle', 'blog'),
    allowNull: false
  },
  slug: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      is: /^[a-z0-9-]+$/,
      len: [3, 200]
    }
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      len: [3, 200]
    }
  },
  excerpt: {
    type: DataTypes.TEXT,
    allowNull: true,
    validate: {
      len: [0, 500]
    }
  },
  body_md: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  body_html: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  tags: {
    type: DataTypes.JSON,
    defaultValue: [],
    validate: {
      isValidTags(value) {
        if (value && Array.isArray(value)) {
          if (value.length > 20) {
            throw new Error('Maximum 20 tags allowed');
          }
          value.forEach(tag => {
            if (typeof tag !== 'string' || tag.length > 50 || !/^[a-zA-Z0-9-_\s]+$/.test(tag)) {
              throw new Error('Invalid tag format');
            }
          });
        }
      }
    }
  },
  category: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      isIn: [[
        // Solutions categories
        'llms', 'agents', 'rag', 'automations', 'data', 'marketing', 'ops', 'coding', 'sales',
        // Prompts categories
        'writing', 'analysis', 'creative', 'business', 'technical', 'research',
        // Tools categories
        'prompt-engineering', 'automation', 'analytics', 'productivity', 'development',
        // Hustles categories
        'content-creation', 'consulting', 'saas', 'ecommerce', 'freelancing', 'courses',
        // Blog categories
        'news', 'tutorials', 'case-studies', 'industry-insights', 'product-updates'
      ]]
    }
  },
  difficulty: {
    type: DataTypes.ENUM('beginner', 'intermediate', 'advanced'),
    allowNull: true
  },
  format: {
    type: DataTypes.ENUM('guide', 'checklist', 'template', 'tool', 'video', 'course'),
    allowNull: true
  },
  author_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  status: {
    type: DataTypes.ENUM('draft', 'review', 'published', 'archived'),
    defaultValue: 'draft',
    allowNull: false
  },
  featured: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  premium: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  hero_image_url: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      isUrl: true
    }
  },
  hero_image_alt: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      len: [0, 200]
    }
  },
  thumbnail_url: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      isUrl: true
    }
  },
  video_url: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      isUrl: true
    }
  },
  reading_time: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: {
      min: 1
    }
  },
  view_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  download_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  like_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  comment_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  assets: {
    type: DataTypes.JSON,
    defaultValue: {},
    validate: {
      isValidAssets(value) {
        if (value && typeof value === 'object') {
          const allowedTypes = ['pdf', 'zip', 'csv', 'xlsx', 'docx', 'pptx', 'json', 'txt'];
          if (value.files && Array.isArray(value.files)) {
            value.files.forEach(file => {
              if (!file.name || !file.url || !file.type || !file.size) {
                throw new Error('Invalid file asset structure');
              }
              if (!allowedTypes.includes(file.type)) {
                throw new Error(`Invalid file type: ${file.type}`);
              }
            });
          }
        }
      }
    }
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {},
    validate: {
      isValidMetadata(value) {
        if (value && typeof value === 'object') {
          // Validate specific metadata based on content type
          if (value.prompt && typeof value.prompt === 'object') {
            const { model, temperature, max_tokens, system_prompt } = value.prompt;
            if (temperature && (temperature < 0 || temperature > 2)) {
              throw new Error('Temperature must be between 0 and 2');
            }
            if (max_tokens && (max_tokens < 1 || max_tokens > 32000)) {
              throw new Error('Max tokens must be between 1 and 32000');
            }
          }
          
          if (value.hustle && typeof value.hustle === 'object') {
            const { time_to_roi, income_potential, required_tools } = value.hustle;
            if (time_to_roi && !['1-7 days', '1-4 weeks', '1-3 months', '3-6 months', '6+ months'].includes(time_to_roi)) {
              throw new Error('Invalid time to ROI value');
            }
          }
        }
      }
    }
  },
  seo_title: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      len: [0, 60]
    }
  },
  seo_description: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      len: [0, 160]
    }
  },
  seo_keywords: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  published_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  scheduled_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  sort_order: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  }
}, {
  tableName: 'content',
  indexes: [
    {
      unique: true,
      fields: ['type', 'slug']
    },
    {
      fields: ['status']
    },
    {
      fields: ['type']
    },
    {
      fields: ['category']
    },
    {
      fields: ['author_id']
    },
    {
      fields: ['published_at']
    },
    {
      fields: ['featured']
    },
    {
      fields: ['premium']
    },
    {
      fields: ['tags'],
      using: 'gin'
    }
  ],
  hooks: {
    beforeSave: async (content) => {
      // Generate HTML from Markdown
      if (content.changed('body_md')) {
        const html = marked(content.body_md);
        content.body_html = purify.sanitize(html);
        
        // Calculate reading time (average 200 words per minute)
        const wordCount = content.body_md.split(/\s+/).length;
        content.reading_time = Math.max(1, Math.ceil(wordCount / 200));
      }
      
      // Auto-generate excerpt if not provided
      if (!content.excerpt && content.body_md) {
        const plainText = content.body_md.replace(/[#*`\[\]()]/g, '').trim();
        content.excerpt = plainText.substring(0, 200) + (plainText.length > 200 ? '...' : '');
      }
      
      // Set published_at when status changes to published
      if (content.changed('status') && content.status === 'published' && !content.published_at) {
        content.published_at = new Date();
      }
      
      // Generate SEO fields if not provided
      if (!content.seo_title) {
        content.seo_title = content.title.substring(0, 60);
      }
      
      if (!content.seo_description) {
        content.seo_description = content.excerpt?.substring(0, 160) || '';
      }
    }
  }
});

// Instance methods
Content.prototype.incrementView = function() {
  this.view_count += 1;
  return this.save({ fields: ['view_count'] });
};

Content.prototype.incrementDownload = function() {
  this.download_count += 1;
  return this.save({ fields: ['download_count'] });
};

Content.prototype.updateCounts = function(field, increment = 1) {
  this[field] = Math.max(0, this[field] + increment);
  return this.save({ fields: [field] });
};

Content.prototype.isPublished = function() {
  return this.status === 'published' && 
         (!this.scheduled_at || new Date(this.scheduled_at) <= new Date()) &&
         (!this.expires_at || new Date(this.expires_at) > new Date());
};

Content.prototype.canUserAccess = function(user) {
  if (!this.isPublished()) return false;
  if (!this.premium) return true;
  if (!user) return false;
  
  return user.canAccess('downloads');
};

Content.prototype.getReadableUrl = function() {
  return `/${this.type}s/${this.slug}`;
};

Content.prototype.getShareableData = function() {
  return {
    title: this.title,
    description: this.excerpt,
    url: this.getReadableUrl(),
    image: this.hero_image_url || this.thumbnail_url,
    type: this.type
  };
};

Content.prototype.getStructuredData = function() {
  const baseData = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: this.title,
    description: this.excerpt,
    image: this.hero_image_url,
    datePublished: this.published_at,
    dateModified: this.updated_at,
    author: {
      '@type': 'Person',
      name: this.Author?.name || 'AI HackTools'
    },
    publisher: {
      '@type': 'Organization',
      name: 'AI HackTools',
      logo: {
        '@type': 'ImageObject',
        url: 'https://aihacktools.com/logo.png'
      }
    }
  };
  
  if (this.type === 'blog') {
    baseData['@type'] = 'BlogPosting';
    baseData.wordCount = this.body_md?.split(/\s+/).length || 0;
    baseData.timeRequired = `PT${this.reading_time}M`;
  }
  
  return baseData;
};

Content.prototype.generateSlug = function(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim('-');
};

// Class methods
Content.findPublished = function(options = {}) {
  return this.findAll({
    where: {
      status: 'published',
      ...options.where
    },
    order: options.order || [['published_at', 'DESC']],
    ...options
  });
};

Content.findByTypeAndSlug = function(type, slug) {
  return this.findOne({
    where: { type, slug, status: 'published' },
    include: ['Author', 'Comments', 'Reactions']
  });
};

Content.findFeatured = function(type, limit = 5) {
  return this.findAll({
    where: {
      type,
      status: 'published',
      featured: true
    },
    order: [['sort_order', 'ASC'], ['published_at', 'DESC']],
    limit
  });
};

Content.findByCategory = function(type, category, options = {}) {
  return this.findAll({
    where: {
      type,
      category,
      status: 'published'
    },
    order: [['published_at', 'DESC']],
    ...options
  });
};

Content.searchContent = function(query, filters = {}) {
  const whereClause = {
    status: 'published',
    [sequelize.Op.or]: [
      { title: { [sequelize.Op.iLike]: `%${query}%` } },
      { excerpt: { [sequelize.Op.iLike]: `%${query}%` } },
      { body_md: { [sequelize.Op.iLike]: `%${query}%` } },
      { tags: { [sequelize.Op.overlap]: [query] } }
    ]
  };
  
  if (filters.type) whereClause.type = filters.type;
  if (filters.category) whereClause.category = filters.category;
  if (filters.difficulty) whereClause.difficulty = filters.difficulty;
  if (filters.premium !== undefined) whereClause.premium = filters.premium;
  
  return this.findAll({
    where: whereClause,
    order: [['published_at', 'DESC']],
    limit: filters.limit || 50
  });
};

Content.getPopular = function(type, timeframe = '30 days', limit = 10) {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      type,
      status: 'published',
      published_at: { [sequelize.Op.gte]: since }
    },
    order: [
      [sequelize.literal('(view_count + download_count * 2 + like_count * 3)'), 'DESC'],
      ['published_at', 'DESC']
    ],
    limit
  });
};

module.exports = Content;