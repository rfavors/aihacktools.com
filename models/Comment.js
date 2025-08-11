const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const { marked } = require('marked');
const DOMPurify = require('dompurify');
const { JSDOM } = require('jsdom');

const window = new JSDOM('').window;
const purify = DOMPurify(window);

const Comment = sequelize.define('Comment', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  content_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'content',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  parent_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'comments',
      key: 'id'
    },
    onDelete: 'CASCADE'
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
  body_md: {
    type: DataTypes.TEXT,
    allowNull: false,
    validate: {
      len: [1, 5000],
      notEmpty: true
    }
  },
  body_html: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  media_urls: {
    type: DataTypes.JSON,
    defaultValue: [],
    validate: {
      isValidMedia(value) {
        if (value && Array.isArray(value)) {
          if (value.length > 5) {
            throw new Error('Maximum 5 media items allowed per comment');
          }
          value.forEach(media => {
            if (!media.url || !media.type) {
              throw new Error('Media must have url and type');
            }
            if (!['image', 'video', 'youtube'].includes(media.type)) {
              throw new Error('Invalid media type');
            }
            if (media.type === 'youtube' && !media.url.match(/^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)/)) {
              throw new Error('Invalid YouTube URL');
            }
          });
        }
      }
    }
  },
  mentions: {
    type: DataTypes.JSON,
    defaultValue: [],
    validate: {
      isValidMentions(value) {
        if (value && Array.isArray(value)) {
          if (value.length > 10) {
            throw new Error('Maximum 10 mentions allowed per comment');
          }
        }
      }
    }
  },
  status: {
    type: DataTypes.ENUM('visible', 'hidden', 'flagged', 'deleted', 'pending'),
    defaultValue: 'visible',
    allowNull: false
  },
  like_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  reply_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  edited: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  edited_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  pinned: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  pinned_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  pinned_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  moderation_notes: {
    type: DataTypes.TEXT,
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
  ip_address: {
    type: DataTypes.INET,
    allowNull: true
  },
  user_agent: {
    type: DataTypes.STRING,
    allowNull: true
  },
  spam_score: {
    type: DataTypes.FLOAT,
    defaultValue: 0,
    validate: {
      min: 0,
      max: 1
    }
  },
  sentiment_score: {
    type: DataTypes.FLOAT,
    allowNull: true,
    validate: {
      min: -1,
      max: 1
    }
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {}
  }
}, {
  tableName: 'comments',
  indexes: [
    {
      fields: ['content_id']
    },
    {
      fields: ['parent_id']
    },
    {
      fields: ['user_id']
    },
    {
      fields: ['status']
    },
    {
      fields: ['created_at']
    },
    {
      fields: ['pinned']
    },
    {
      fields: ['like_count']
    }
  ],
  hooks: {
    beforeSave: async (comment) => {
      // Generate HTML from Markdown
      if (comment.changed('body_md')) {
        const html = marked(comment.body_md);
        comment.body_html = purify.sanitize(html);
        
        // Extract mentions from markdown
        const mentionRegex = /@([a-zA-Z0-9_-]+)/g;
        const mentions = [];
        let match;
        
        while ((match = mentionRegex.exec(comment.body_md)) !== null) {
          const handle = match[1];
          // Here you would look up the user by handle and get their ID
          // For now, we'll just store the handle in metadata
          if (!comment.metadata) comment.metadata = {};
          if (!comment.metadata.mentioned_handles) comment.metadata.mentioned_handles = [];
          if (!comment.metadata.mentioned_handles.includes(handle)) {
            comment.metadata.mentioned_handles.push(handle);
          }
        }
        
        // Set edited flag if this is an update
        if (!comment.isNewRecord && comment.changed('body_md')) {
          comment.edited = true;
          comment.edited_at = new Date();
        }
      }
    },
    afterCreate: async (comment) => {
      // Update parent comment reply count
      if (comment.parent_id) {
        await Comment.increment('reply_count', {
          where: { id: comment.parent_id }
        });
      }
      
      // Update content comment count
      const Content = require('./Content');
      await Content.increment('comment_count', {
        where: { id: comment.content_id }
      });
    },
    afterDestroy: async (comment) => {
      // Update parent comment reply count
      if (comment.parent_id) {
        await Comment.decrement('reply_count', {
          where: { id: comment.parent_id }
        });
      }
      
      // Update content comment count
      const Content = require('./Content');
      await Content.decrement('comment_count', {
        where: { id: comment.content_id }
      });
    }
  }
});

// Instance methods
Comment.prototype.isVisible = function() {
  return this.status === 'visible';
};

Comment.prototype.canUserEdit = function(user) {
  if (!user) return false;
  if (user.hasPermission('moderator')) return true;
  if (user.id === this.user_id) {
    // Allow editing within 15 minutes of creation
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    return new Date(this.created_at) > fifteenMinutesAgo;
  }
  return false;
};

Comment.prototype.canUserDelete = function(user) {
  if (!user) return false;
  if (user.hasPermission('moderator')) return true;
  return user.id === this.user_id;
};

Comment.prototype.canUserPin = function(user) {
  if (!user) return false;
  return user.hasPermission('moderator');
};

Comment.prototype.getDepth = async function() {
  let depth = 0;
  let currentComment = this;
  
  while (currentComment.parent_id) {
    depth++;
    currentComment = await Comment.findByPk(currentComment.parent_id);
    if (!currentComment) break;
  }
  
  return depth;
};

Comment.prototype.getThread = async function() {
  const thread = [];
  let currentComment = this;
  
  while (currentComment.parent_id) {
    currentComment = await Comment.findByPk(currentComment.parent_id, {
      include: ['User']
    });
    if (currentComment) {
      thread.unshift(currentComment);
    } else {
      break;
    }
  }
  
  return thread;
};

Comment.prototype.getReplies = function(options = {}) {
  return Comment.findAll({
    where: {
      parent_id: this.id,
      status: 'visible'
    },
    include: ['User', 'Reactions'],
    order: [['pinned', 'DESC'], ['created_at', 'ASC']],
    ...options
  });
};

Comment.prototype.pin = async function(userId) {
  this.pinned = true;
  this.pinned_by = userId;
  this.pinned_at = new Date();
  return await this.save();
};

Comment.prototype.unpin = async function() {
  this.pinned = false;
  this.pinned_by = null;
  this.pinned_at = null;
  return await this.save();
};

Comment.prototype.hide = async function(userId, reason = null) {
  this.status = 'hidden';
  this.moderated_by = userId;
  this.moderated_at = new Date();
  if (reason) {
    this.moderation_notes = reason;
  }
  return await this.save();
};

Comment.prototype.restore = async function(userId) {
  this.status = 'visible';
  this.moderated_by = userId;
  this.moderated_at = new Date();
  return await this.save();
};

Comment.prototype.softDelete = async function(userId = null) {
  this.status = 'deleted';
  this.body_md = '[deleted]';
  this.body_html = '<p>[deleted]</p>';
  this.media_urls = [];
  if (userId) {
    this.moderated_by = userId;
    this.moderated_at = new Date();
  }
  return await this.save();
};

Comment.prototype.getNotificationData = function() {
  return {
    id: this.id,
    content_id: this.content_id,
    user_id: this.user_id,
    parent_id: this.parent_id,
    body_preview: this.body_md.substring(0, 100),
    created_at: this.created_at
  };
};

// Class methods
Comment.findByContentId = function(contentId, options = {}) {
  return this.findAll({
    where: {
      content_id: contentId,
      status: 'visible',
      parent_id: null // Only top-level comments
    },
    include: [
      'User',
      'Reactions',
      {
        model: Comment,
        as: 'Replies',
        where: { status: 'visible' },
        required: false,
        include: ['User', 'Reactions'],
        order: [['pinned', 'DESC'], ['created_at', 'ASC']]
      }
    ],
    order: [['pinned', 'DESC'], ['created_at', 'DESC']],
    ...options
  });
};

Comment.findThreaded = function(contentId, maxDepth = 3) {
  return this.findAll({
    where: {
      content_id: contentId,
      status: 'visible'
    },
    include: ['User', 'Reactions'],
    order: [['parent_id', 'ASC'], ['pinned', 'DESC'], ['created_at', 'ASC']]
  }).then(comments => {
    // Build threaded structure
    const commentMap = new Map();
    const rootComments = [];
    
    comments.forEach(comment => {
      comment.replies = [];
      commentMap.set(comment.id, comment);
    });
    
    comments.forEach(comment => {
      if (comment.parent_id) {
        const parent = commentMap.get(comment.parent_id);
        if (parent) {
          parent.replies.push(comment);
        }
      } else {
        rootComments.push(comment);
      }
    });
    
    return rootComments;
  });
};

Comment.findRecentByUser = function(userId, limit = 10) {
  return this.findAll({
    where: {
      user_id: userId,
      status: 'visible'
    },
    include: ['Content'],
    order: [['created_at', 'DESC']],
    limit
  });
};

Comment.findFlagged = function(options = {}) {
  return this.findAll({
    where: {
      status: 'flagged'
    },
    include: ['User', 'Content', 'Flags'],
    order: [['created_at', 'DESC']],
    ...options
  });
};

Comment.findPending = function(options = {}) {
  return this.findAll({
    where: {
      status: 'pending'
    },
    include: ['User', 'Content'],
    order: [['created_at', 'ASC']],
    ...options
  });
};

Comment.getStats = function(timeframe = '30 days') {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      created_at: { [sequelize.Op.gte]: since }
    },
    attributes: [
      [sequelize.fn('COUNT', sequelize.col('id')), 'total_comments'],
      [sequelize.fn('COUNT', sequelize.literal("CASE WHEN status = 'flagged' THEN 1 END")), 'flagged_comments'],
      [sequelize.fn('AVG', sequelize.col('like_count')), 'avg_likes'],
      [sequelize.fn('COUNT', sequelize.literal("CASE WHEN parent_id IS NULL THEN 1 END")), 'top_level_comments'],
      [sequelize.fn('COUNT', sequelize.literal("CASE WHEN parent_id IS NOT NULL THEN 1 END")), 'replies']
    ],
    raw: true
  });
};

module.exports = Comment;