const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Flag = sequelize.define('Flag', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  target_type: {
    type: DataTypes.ENUM('content', 'comment', 'community_post', 'user'),
    allowNull: false
  },
  target_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  reporter_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  reason: {
    type: DataTypes.ENUM(
      'spam',
      'harassment',
      'hate_speech',
      'violence',
      'misinformation',
      'copyright',
      'inappropriate_content',
      'off_topic',
      'duplicate',
      'other'
    ),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
    validate: {
      len: [0, 1000]
    }
  },
  status: {
    type: DataTypes.ENUM('pending', 'reviewing', 'resolved', 'dismissed'),
    defaultValue: 'pending',
    allowNull: false
  },
  priority: {
    type: DataTypes.ENUM('low', 'medium', 'high', 'urgent'),
    defaultValue: 'medium',
    allowNull: false
  },
  resolved_by: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  resolved_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  resolution: {
    type: DataTypes.ENUM(
      'no_action',
      'content_hidden',
      'content_removed',
      'user_warned',
      'user_suspended',
      'user_banned',
      'escalated'
    ),
    allowNull: true
  },
  resolution_notes: {
    type: DataTypes.TEXT,
    allowNull: true,
    validate: {
      len: [0, 1000]
    }
  },
  auto_flagged: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  confidence_score: {
    type: DataTypes.FLOAT,
    allowNull: true,
    validate: {
      min: 0,
      max: 1
    }
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {},
    validate: {
      isValidMetadata(value) {
        if (value && typeof value === 'object') {
          // Validate auto-moderation metadata
          if (value.auto_moderation) {
            const { service, model, scores } = value.auto_moderation;
            if (scores && typeof scores === 'object') {
              Object.values(scores).forEach(score => {
                if (typeof score !== 'number' || score < 0 || score > 1) {
                  throw new Error('Invalid moderation score');
                }
              });
            }
          }
        }
      }
    }
  },
  ip_address: {
    type: DataTypes.INET,
    allowNull: true
  },
  user_agent: {
    type: DataTypes.STRING,
    allowNull: true
  }
}, {
  tableName: 'flags',
  indexes: [
    {
      fields: ['target_type', 'target_id']
    },
    {
      fields: ['reporter_id']
    },
    {
      fields: ['status']
    },
    {
      fields: ['priority']
    },
    {
      fields: ['reason']
    },
    {
      fields: ['resolved_by']
    },
    {
      fields: ['created_at']
    },
    {
      fields: ['auto_flagged']
    },
    {
      unique: true,
      fields: ['target_type', 'target_id', 'reporter_id', 'reason']
    }
  ],
  hooks: {
    afterCreate: async (flag) => {
      // Auto-escalate high priority flags
      if (flag.priority === 'urgent') {
        await flag.escalate();
      }
      
      // Update target status if auto-flagged with high confidence
      if (flag.auto_flagged && flag.confidence_score > 0.8) {
        await flag.updateTargetStatus('flagged');
      }
    }
  }
});

// Instance methods
Flag.prototype.resolve = async function(resolverId, resolution, notes = null) {
  this.status = 'resolved';
  this.resolved_by = resolverId;
  this.resolved_at = new Date();
  this.resolution = resolution;
  if (notes) {
    this.resolution_notes = notes;
  }
  
  await this.save();
  
  // Apply resolution action
  await this.applyResolution();
  
  return this;
};

Flag.prototype.dismiss = async function(resolverId, notes = null) {
  this.status = 'dismissed';
  this.resolved_by = resolverId;
  this.resolved_at = new Date();
  this.resolution = 'no_action';
  if (notes) {
    this.resolution_notes = notes;
  }
  
  await this.save();
  return this;
};

Flag.prototype.escalate = async function() {
  this.priority = 'urgent';
  this.status = 'reviewing';
  await this.save();
  
  // Send notification to moderators
  // This would integrate with notification system
  console.log(`Flag ${this.id} escalated to urgent priority`);
  
  return this;
};

Flag.prototype.updateTargetStatus = async function(status) {
  try {
    switch (this.target_type) {
      case 'content':
        const Content = require('./Content');
        await Content.update(
          { status: status === 'flagged' ? 'review' : 'published' },
          { where: { id: this.target_id } }
        );
        break;
        
      case 'comment':
        const Comment = require('./Comment');
        await Comment.update(
          { status: status === 'flagged' ? 'flagged' : 'visible' },
          { where: { id: this.target_id } }
        );
        break;
        
      case 'community_post':
        const CommunityPost = require('./CommunityPost');
        await CommunityPost.update(
          { status: status === 'flagged' ? 'flagged' : 'published' },
          { where: { id: this.target_id } }
        );
        break;
        
      case 'user':
        // Handle user flags differently
        break;
    }
  } catch (error) {
    console.error(`Failed to update target status for flag ${this.id}:`, error);
  }
};

Flag.prototype.applyResolution = async function() {
  try {
    switch (this.resolution) {
      case 'content_hidden':
        await this.updateTargetStatus('hidden');
        break;
        
      case 'content_removed':
        await this.removeTarget();
        break;
        
      case 'user_warned':
        await this.warnUser();
        break;
        
      case 'user_suspended':
        await this.suspendUser();
        break;
        
      case 'user_banned':
        await this.banUser();
        break;
        
      case 'escalated':
        await this.escalate();
        break;
        
      default:
        // no_action - do nothing
        break;
    }
  } catch (error) {
    console.error(`Failed to apply resolution for flag ${this.id}:`, error);
  }
};

Flag.prototype.removeTarget = async function() {
  try {
    switch (this.target_type) {
      case 'content':
        const Content = require('./Content');
        await Content.update(
          { status: 'archived' },
          { where: { id: this.target_id } }
        );
        break;
        
      case 'comment':
        const Comment = require('./Comment');
        const comment = await Comment.findByPk(this.target_id);
        if (comment) {
          await comment.softDelete(this.resolved_by);
        }
        break;
        
      case 'community_post':
        const CommunityPost = require('./CommunityPost');
        await CommunityPost.update(
          { status: 'removed' },
          { where: { id: this.target_id } }
        );
        break;
    }
  } catch (error) {
    console.error(`Failed to remove target for flag ${this.id}:`, error);
  }
};

Flag.prototype.warnUser = async function() {
  // This would integrate with user warning system
  console.log(`Warning user for flag ${this.id}`);
};

Flag.prototype.suspendUser = async function() {
  // This would integrate with user suspension system
  console.log(`Suspending user for flag ${this.id}`);
};

Flag.prototype.banUser = async function() {
  // This would integrate with user ban system
  console.log(`Banning user for flag ${this.id}`);
};

Flag.prototype.getTargetInfo = async function() {
  try {
    switch (this.target_type) {
      case 'content':
        const Content = require('./Content');
        return await Content.findByPk(this.target_id, {
          attributes: ['id', 'title', 'type', 'status', 'author_id']
        });
        
      case 'comment':
        const Comment = require('./Comment');
        return await Comment.findByPk(this.target_id, {
          attributes: ['id', 'body_md', 'status', 'user_id', 'content_id'],
          include: ['User']
        });
        
      case 'community_post':
        const CommunityPost = require('./CommunityPost');
        return await CommunityPost.findByPk(this.target_id, {
          attributes: ['id', 'title', 'status', 'user_id']
        });
        
      case 'user':
        const User = require('./User');
        return await User.findByPk(this.target_id, {
          attributes: ['id', 'name', 'email', 'role', 'is_active']
        });
        
      default:
        return null;
    }
  } catch (error) {
    console.error(`Failed to get target info for flag ${this.id}:`, error);
    return null;
  }
};

// Class methods
Flag.findPending = function(options = {}) {
  return this.findAll({
    where: {
      status: 'pending'
    },
    include: ['Reporter'],
    order: [['priority', 'DESC'], ['created_at', 'ASC']],
    ...options
  });
};

Flag.findByTarget = function(targetType, targetId) {
  return this.findAll({
    where: {
      target_type: targetType,
      target_id: targetId
    },
    include: ['Reporter', 'Resolver'],
    order: [['created_at', 'DESC']]
  });
};

Flag.findByReporter = function(reporterId, options = {}) {
  return this.findAll({
    where: {
      reporter_id: reporterId
    },
    order: [['created_at', 'DESC']],
    ...options
  });
};

Flag.findByReason = function(reason, options = {}) {
  return this.findAll({
    where: {
      reason,
      status: 'pending'
    },
    order: [['priority', 'DESC'], ['created_at', 'ASC']],
    ...options
  });
};

Flag.getStats = function(timeframe = '30 days') {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      created_at: { [sequelize.Op.gte]: since }
    },
    attributes: [
      'reason',
      'status',
      'resolution',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count']
    ],
    group: ['reason', 'status', 'resolution']
  });
};

Flag.getModerationQueue = function(limit = 50) {
  return this.findAll({
    where: {
      status: ['pending', 'reviewing']
    },
    include: [
      'Reporter',
      {
        model: require('./User'),
        as: 'Resolver',
        required: false
      }
    ],
    order: [
      ['priority', 'DESC'],
      ['created_at', 'ASC']
    ],
    limit
  });
};

Flag.getRepeatedOffenders = function(timeframe = '30 days', threshold = 3) {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      created_at: { [sequelize.Op.gte]: since },
      resolution: ['content_hidden', 'content_removed', 'user_warned']
    },
    attributes: [
      'target_id',
      'target_type',
      [sequelize.fn('COUNT', sequelize.col('id')), 'flag_count']
    ],
    group: ['target_id', 'target_type'],
    having: sequelize.literal(`COUNT(id) >= ${threshold}`),
    order: [[sequelize.literal('flag_count'), 'DESC']]
  });
};

Flag.bulkResolve = async function(flagIds, resolverId, resolution, notes = null) {
  const flags = await this.findAll({
    where: {
      id: flagIds,
      status: ['pending', 'reviewing']
    }
  });
  
  const results = [];
  
  for (const flag of flags) {
    try {
      await flag.resolve(resolverId, resolution, notes);
      results.push({ id: flag.id, success: true });
    } catch (error) {
      results.push({ id: flag.id, success: false, error: error.message });
    }
  }
  
  return results;
};

module.exports = Flag;