const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const marked = require('marked');
const createDOMPurify = require('dompurify');
const { JSDOM } = require('jsdom');

const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window);

const CommunityPost = sequelize.define('CommunityPost', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  title: {
    type: DataTypes.STRING(200),
    allowNull: false,
    validate: {
      len: [3, 200],
      notEmpty: true
    }
  },
  slug: {
    type: DataTypes.STRING(250),
    allowNull: true,
    unique: true,
    validate: {
      is: /^[a-z0-9-]+$/
    }
  },
  body_md: {
    type: DataTypes.TEXT,
    allowNull: false,
    validate: {
      len: [10, 50000],
      notEmpty: true
    }
  },
  body_html: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  excerpt: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  media_urls: {
    type: DataTypes.JSON,
    defaultValue: [],
    validate: {
      isValidMediaUrls(value) {
        if (!Array.isArray(value)) {
          throw new Error('Media URLs must be an array');
        }
        
        if (value.length > 10) {
          throw new Error('Maximum 10 media files allowed');
        }
        
        value.forEach(media => {
          if (!media.url || !media.type) {
            throw new Error('Each media item must have url and type');
          }
          
          if (!['image', 'video'].includes(media.type)) {
            throw new Error('Media type must be image or video');
          }
        });
      }
    }
  },
  youtube_url: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      isYouTubeUrl(value) {
        if (value && !value.match(/^https?:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/)) {
          throw new Error('Invalid YouTube URL format');
        }
      }
    }
  },
  tags: {
    type: DataTypes.JSON,
    defaultValue: [],
    validate: {
      isValidTags(value) {
        if (!Array.isArray(value)) {
          throw new Error('Tags must be an array');
        }
        
        if (value.length > 10) {
          throw new Error('Maximum 10 tags allowed');
        }
        
        value.forEach(tag => {
          if (typeof tag !== 'string' || tag.length < 2 || tag.length > 30) {
            throw new Error('Each tag must be 2-30 characters');
          }
          
          if (!tag.match(/^[a-zA-Z0-9-_\s]+$/)) {
            throw new Error('Tags can only contain letters, numbers, hyphens, underscores, and spaces');
          }
        });
      }
    }
  },
  category: {
    type: DataTypes.ENUM(
      'show_and_tell',
      'tutorial',
      'question',
      'discussion',
      'showcase',
      'feedback',
      'announcement',
      'resource'
    ),
    defaultValue: 'show_and_tell',
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('draft', 'pending', 'published', 'flagged', 'removed', 'archived'),
    defaultValue: 'pending',
    allowNull: false
  },
  featured: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  pinned: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  view_count: {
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
  share_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  reading_time: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: {
      min: 1
    }
  },
  published_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  featured_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  moderated_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  moderated_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  moderation_notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {},
    validate: {
      isValidMetadata(value) {
        if (value && typeof value !== 'object') {
          throw new Error('Metadata must be an object');
        }
      }
    }
  },
  ip_address: {
    type: DataTypes.STRING,
    allowNull: true
  },
  user_agent: {
    type: DataTypes.STRING,
    allowNull: true
  }
}, {
  tableName: 'community_posts',
  indexes: [
    {
      fields: ['user_id']
    },
    {
      fields: ['status']
    },
    {
      fields: ['category']
    },
    {
      fields: ['featured']
    },
    {
      fields: ['pinned']
    },
    {
      fields: ['published_at']
    },
    {
      fields: ['tags'],
      using: 'gin'
    },
    {
      fields: ['created_at']
    },
    {
      fields: ['view_count']
    },
    {
      fields: ['like_count']
    }
  ],
  hooks: {
    beforeValidate: (post) => {
      // Generate slug from title if not provided
      if (!post.slug && post.title) {
        post.slug = post.title
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, '')
          .replace(/\s+/g, '-')
          .replace(/-+/g, '-')
          .trim('-')
          .substring(0, 200);
      }
      
      // Normalize tags
      if (post.tags && Array.isArray(post.tags)) {
        post.tags = post.tags
          .map(tag => tag.toLowerCase().trim())
          .filter((tag, index, arr) => tag && arr.indexOf(tag) === index);
      }
    },
    
    beforeSave: async (post) => {
      // Convert markdown to HTML
      if (post.changed('body_md')) {
        const renderer = new marked.Renderer();
        
        // Custom link renderer for security
        renderer.link = (href, title, text) => {
          const isExternal = !href.startsWith('/') && !href.startsWith('#');
          const target = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
          const titleAttr = title ? ` title="${title}"` : '';
          return `<a href="${href}"${titleAttr}${target}>${text}</a>`;
        };
        
        marked.setOptions({
          renderer,
          gfm: true,
          breaks: true,
          sanitize: false // We'll use DOMPurify instead
        });
        
        const rawHtml = marked(post.body_md);
        post.body_html = DOMPurify.sanitize(rawHtml, {
          ALLOWED_TAGS: [
            'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
            'p', 'br', 'strong', 'em', 'u', 's',
            'ul', 'ol', 'li',
            'blockquote', 'code', 'pre',
            'a', 'img',
            'table', 'thead', 'tbody', 'tr', 'th', 'td'
          ],
          ALLOWED_ATTR: [
            'href', 'title', 'target', 'rel',
            'src', 'alt', 'width', 'height',
            'class'
          ]
        });
        
        // Generate excerpt
        const plainText = post.body_html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        post.excerpt = plainText.length > 300 
          ? plainText.substring(0, 297) + '...' 
          : plainText;
        
        // Calculate reading time (average 200 words per minute)
        const wordCount = plainText.split(/\s+/).length;
        post.reading_time = Math.max(1, Math.ceil(wordCount / 200));
      }
      
      // Set published_at when status changes to published
      if (post.changed('status') && post.status === 'published' && !post.published_at) {
        post.published_at = new Date();
      }
      
      // Set featured_at when featured changes to true
      if (post.changed('featured') && post.featured && !post.featured_at) {
        post.featured_at = new Date();
      }
    }
  }
});

// Instance methods
CommunityPost.prototype.incrementViews = async function() {
  await this.increment('view_count');
  return this;
};

CommunityPost.prototype.incrementLikes = async function() {
  await this.increment('like_count');
  return this;
};

CommunityPost.prototype.decrementLikes = async function() {
  if (this.like_count > 0) {
    await this.decrement('like_count');
  }
  return this;
};

CommunityPost.prototype.incrementComments = async function() {
  await this.increment('comment_count');
  return this;
};

CommunityPost.prototype.decrementComments = async function() {
  if (this.comment_count > 0) {
    await this.decrement('comment_count');
  }
  return this;
};

CommunityPost.prototype.incrementShares = async function() {
  await this.increment('share_count');
  return this;
};

CommunityPost.prototype.isVisible = function() {
  return this.status === 'published';
};

CommunityPost.prototype.canEdit = function(user) {
  if (!user) return false;
  
  // Author can edit their own posts (if not removed/archived)
  if (this.user_id === user.id && !['removed', 'archived'].includes(this.status)) {
    return true;
  }
  
  // Moderators and admins can edit any post
  return ['moderator', 'admin'].includes(user.role);
};

CommunityPost.prototype.canDelete = function(user) {
  if (!user) return false;
  
  // Author can delete their own posts
  if (this.user_id === user.id) {
    return true;
  }
  
  // Moderators and admins can delete any post
  return ['moderator', 'admin'].includes(user.role);
};

CommunityPost.prototype.canModerate = function(user) {
  if (!user) return false;
  return ['moderator', 'admin'].includes(user.role);
};

CommunityPost.prototype.publish = async function(moderatorId = null) {
  this.status = 'published';
  this.published_at = new Date();
  
  if (moderatorId) {
    this.moderated_by = moderatorId;
    this.moderated_at = new Date();
  }
  
  await this.save();
  return this;
};

CommunityPost.prototype.reject = async function(moderatorId, reason = null) {
  this.status = 'removed';
  this.moderated_by = moderatorId;
  this.moderated_at = new Date();
  
  if (reason) {
    this.moderation_notes = reason;
  }
  
  await this.save();
  return this;
};

CommunityPost.prototype.flag = async function() {
  this.status = 'flagged';
  await this.save();
  return this;
};

CommunityPost.prototype.archive = async function() {
  this.status = 'archived';
  await this.save();
  return this;
};

CommunityPost.prototype.feature = async function() {
  this.featured = true;
  this.featured_at = new Date();
  await this.save();
  return this;
};

CommunityPost.prototype.unfeature = async function() {
  this.featured = false;
  this.featured_at = null;
  await this.save();
  return this;
};

CommunityPost.prototype.pin = async function() {
  this.pinned = true;
  await this.save();
  return this;
};

CommunityPost.prototype.unpin = async function() {
  this.pinned = false;
  await this.save();
  return this;
};

CommunityPost.prototype.getShareableData = function() {
  return {
    id: this.id,
    title: this.title,
    excerpt: this.excerpt,
    url: `/community/${this.slug || this.id}`,
    author: this.User ? {
      name: this.User.name,
      handle: this.User.Profile?.handle
    } : null,
    published_at: this.published_at,
    reading_time: this.reading_time,
    tags: this.tags,
    category: this.category
  };
};

// Class methods
CommunityPost.findPublished = function(options = {}) {
  return this.findAll({
    where: {
      status: 'published'
    },
    include: [
      {
        model: require('./User'),
        attributes: ['id', 'name', 'avatar_url'],
        include: [{
          model: require('./Profile'),
          attributes: ['handle']
        }]
      }
    ],
    order: [['published_at', 'DESC']],
    ...options
  });
};

CommunityPost.findFeatured = function(limit = 5) {
  return this.findAll({
    where: {
      status: 'published',
      featured: true
    },
    include: [
      {
        model: require('./User'),
        attributes: ['id', 'name', 'avatar_url'],
        include: [{
          model: require('./Profile'),
          attributes: ['handle']
        }]
      }
    ],
    order: [['featured_at', 'DESC']],
    limit
  });
};

CommunityPost.findPinned = function() {
  return this.findAll({
    where: {
      status: 'published',
      pinned: true
    },
    include: [
      {
        model: require('./User'),
        attributes: ['id', 'name', 'avatar_url'],
        include: [{
          model: require('./Profile'),
          attributes: ['handle']
        }]
      }
    ],
    order: [['created_at', 'DESC']]
  });
};

CommunityPost.findByCategory = function(category, options = {}) {
  return this.findAll({
    where: {
      status: 'published',
      category
    },
    include: [
      {
        model: require('./User'),
        attributes: ['id', 'name', 'avatar_url'],
        include: [{
          model: require('./Profile'),
          attributes: ['handle']
        }]
      }
    ],
    order: [['published_at', 'DESC']],
    ...options
  });
};

CommunityPost.findByTag = function(tag, options = {}) {
  return this.findAll({
    where: {
      status: 'published',
      tags: {
        [sequelize.Op.contains]: [tag]
      }
    },
    include: [
      {
        model: require('./User'),
        attributes: ['id', 'name', 'avatar_url'],
        include: [{
          model: require('./Profile'),
          attributes: ['handle']
        }]
      }
    ],
    order: [['published_at', 'DESC']],
    ...options
  });
};

CommunityPost.findByUser = function(userId, options = {}) {
  return this.findAll({
    where: {
      user_id: userId,
      status: 'published'
    },
    order: [['published_at', 'DESC']],
    ...options
  });
};

CommunityPost.findPending = function(options = {}) {
  return this.findAll({
    where: {
      status: 'pending'
    },
    include: [
      {
        model: require('./User'),
        attributes: ['id', 'name', 'email', 'avatar_url'],
        include: [{
          model: require('./Profile'),
          attributes: ['handle']
        }]
      }
    ],
    order: [['created_at', 'ASC']],
    ...options
  });
};

CommunityPost.findFlagged = function(options = {}) {
  return this.findAll({
    where: {
      status: 'flagged'
    },
    include: [
      {
        model: require('./User'),
        attributes: ['id', 'name', 'email', 'avatar_url']
      }
    ],
    order: [['updated_at', 'DESC']],
    ...options
  });
};

CommunityPost.findPopular = function(timeframe = '7 days', limit = 10) {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      status: 'published',
      published_at: {
        [sequelize.Op.gte]: since
      }
    },
    include: [
      {
        model: require('./User'),
        attributes: ['id', 'name', 'avatar_url'],
        include: [{
          model: require('./Profile'),
          attributes: ['handle']
        }]
      }
    ],
    order: [
      [sequelize.literal('(like_count * 3 + comment_count * 2 + view_count * 0.1)'), 'DESC'],
      ['published_at', 'DESC']
    ],
    limit
  });
};

CommunityPost.search = function(query, options = {}) {
  const searchConditions = {
    status: 'published',
    [sequelize.Op.or]: [
      {
        title: {
          [sequelize.Op.iLike]: `%${query}%`
        }
      },
      {
        body_md: {
          [sequelize.Op.iLike]: `%${query}%`
        }
      },
      {
        tags: {
          [sequelize.Op.overlap]: [query.toLowerCase()]
        }
      }
    ]
  };
  
  return this.findAll({
    where: searchConditions,
    include: [
      {
        model: require('./User'),
        attributes: ['id', 'name', 'avatar_url'],
        include: [{
          model: require('./Profile'),
          attributes: ['handle']
        }]
      }
    ],
    order: [['published_at', 'DESC']],
    ...options
  });
};

CommunityPost.getStats = function(timeframe = '30 days') {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      created_at: {
        [sequelize.Op.gte]: since
      }
    },
    attributes: [
      'status',
      'category',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      [sequelize.fn('SUM', sequelize.col('view_count')), 'total_views'],
      [sequelize.fn('SUM', sequelize.col('like_count')), 'total_likes'],
      [sequelize.fn('SUM', sequelize.col('comment_count')), 'total_comments']
    ],
    group: ['status', 'category']
  });
};

CommunityPost.getTopTags = function(limit = 20) {
  return sequelize.query(`
    SELECT tag, COUNT(*) as count
    FROM (
      SELECT unnest(tags) as tag
      FROM community_posts
      WHERE status = 'published'
        AND created_at >= NOW() - INTERVAL '30 days'
    ) t
    GROUP BY tag
    ORDER BY count DESC
    LIMIT :limit
  `, {
    replacements: { limit },
    type: sequelize.QueryTypes.SELECT
  });
};

module.exports = CommunityPost;