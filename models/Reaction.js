const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Reaction = sequelize.define('Reaction', {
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
  target_type: {
    type: DataTypes.ENUM('content', 'comment'),
    allowNull: false
  },
  target_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  emoji: {
    type: DataTypes.ENUM('like', 'clap', 'heart', 'lightbulb', 'fire', 'rocket', 'thumbs_up', 'thumbs_down'),
    allowNull: false,
    defaultValue: 'like'
  },
  intensity: {
    type: DataTypes.INTEGER,
    defaultValue: 1,
    validate: {
      min: 1,
      max: 5
    }
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {}
  }
}, {
  tableName: 'reactions',
  indexes: [
    {
      unique: true,
      fields: ['user_id', 'target_type', 'target_id', 'emoji']
    },
    {
      fields: ['target_type', 'target_id']
    },
    {
      fields: ['user_id']
    },
    {
      fields: ['emoji']
    },
    {
      fields: ['created_at']
    }
  ],
  hooks: {
    afterCreate: async (reaction) => {
      await reaction.updateTargetCount(1);
    },
    afterDestroy: async (reaction) => {
      await reaction.updateTargetCount(-1);
    },
    afterUpdate: async (reaction, options) => {
      // If emoji changed, update counts
      if (reaction.changed('emoji')) {
        const previousEmoji = reaction._previousDataValues.emoji;
        await reaction.updateTargetCount(-1, previousEmoji);
        await reaction.updateTargetCount(1, reaction.emoji);
      }
    }
  }
});

// Instance methods
Reaction.prototype.updateTargetCount = async function(increment, emoji = null) {
  const targetEmoji = emoji || this.emoji;
  const countField = this.getCountField(targetEmoji);
  
  if (this.target_type === 'content') {
    const Content = require('./Content');
    await Content.increment(countField, {
      by: increment,
      where: { id: this.target_id }
    });
  } else if (this.target_type === 'comment') {
    const Comment = require('./Comment');
    await Comment.increment(countField, {
      by: increment,
      where: { id: this.target_id }
    });
  }
};

Reaction.prototype.getCountField = function(emoji) {
  // Map emoji types to database count fields
  const emojiToField = {
    'like': 'like_count',
    'clap': 'like_count',
    'heart': 'like_count',
    'lightbulb': 'like_count',
    'fire': 'like_count',
    'rocket': 'like_count',
    'thumbs_up': 'like_count',
    'thumbs_down': 'like_count'
  };
  
  return emojiToField[emoji] || 'like_count';
};

Reaction.prototype.getDisplayData = function() {
  const emojiData = {
    'like': { symbol: '👍', label: 'Like', color: '#3b82f6' },
    'clap': { symbol: '👏', label: 'Clap', color: '#f59e0b' },
    'heart': { symbol: '❤️', label: 'Love', color: '#ef4444' },
    'lightbulb': { symbol: '💡', label: 'Insightful', color: '#eab308' },
    'fire': { symbol: '🔥', label: 'Fire', color: '#f97316' },
    'rocket': { symbol: '🚀', label: 'Amazing', color: '#8b5cf6' },
    'thumbs_up': { symbol: '👍', label: 'Thumbs Up', color: '#22c55e' },
    'thumbs_down': { symbol: '👎', label: 'Thumbs Down', color: '#ef4444' }
  };
  
  return emojiData[this.emoji] || emojiData['like'];
};

// Class methods
Reaction.findByTarget = function(targetType, targetId, options = {}) {
  return this.findAll({
    where: {
      target_type: targetType,
      target_id: targetId
    },
    include: ['User'],
    order: [['created_at', 'DESC']],
    ...options
  });
};

Reaction.getTargetSummary = function(targetType, targetId) {
  return this.findAll({
    where: {
      target_type: targetType,
      target_id: targetId
    },
    attributes: [
      'emoji',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      [sequelize.fn('SUM', sequelize.col('intensity')), 'total_intensity']
    ],
    group: ['emoji'],
    order: [[sequelize.literal('count'), 'DESC']]
  });
};

Reaction.getUserReaction = function(userId, targetType, targetId) {
  return this.findOne({
    where: {
      user_id: userId,
      target_type: targetType,
      target_id: targetId
    }
  });
};

Reaction.toggleReaction = async function(userId, targetType, targetId, emoji = 'like', intensity = 1) {
  const existingReaction = await this.findOne({
    where: {
      user_id: userId,
      target_type: targetType,
      target_id: targetId,
      emoji: emoji
    }
  });
  
  if (existingReaction) {
    // Remove reaction if it exists
    await existingReaction.destroy();
    return { action: 'removed', reaction: null };
  } else {
    // Check if user has a different reaction on this target
    const otherReaction = await this.findOne({
      where: {
        user_id: userId,
        target_type: targetType,
        target_id: targetId
      }
    });
    
    if (otherReaction) {
      // Update existing reaction to new emoji
      otherReaction.emoji = emoji;
      otherReaction.intensity = intensity;
      await otherReaction.save();
      return { action: 'updated', reaction: otherReaction };
    } else {
      // Create new reaction
      const newReaction = await this.create({
        user_id: userId,
        target_type: targetType,
        target_id: targetId,
        emoji: emoji,
        intensity: intensity
      });
      return { action: 'created', reaction: newReaction };
    }
  }
};

Reaction.getPopularContent = function(targetType, timeframe = '7 days', limit = 10) {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      target_type: targetType,
      created_at: { [sequelize.Op.gte]: since }
    },
    attributes: [
      'target_id',
      [sequelize.fn('COUNT', sequelize.col('id')), 'reaction_count'],
      [sequelize.fn('SUM', sequelize.col('intensity')), 'total_score']
    ],
    group: ['target_id'],
    order: [[sequelize.literal('total_score'), 'DESC']],
    limit
  });
};

Reaction.getUserStats = function(userId, timeframe = '30 days') {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      user_id: userId,
      created_at: { [sequelize.Op.gte]: since }
    },
    attributes: [
      'emoji',
      'target_type',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count']
    ],
    group: ['emoji', 'target_type'],
    order: [[sequelize.literal('count'), 'DESC']]
  });
};

Reaction.getReactionTrends = function(timeframe = '30 days') {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      created_at: { [sequelize.Op.gte]: since }
    },
    attributes: [
      [sequelize.fn('DATE', sequelize.col('created_at')), 'date'],
      'emoji',
      'target_type',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count']
    ],
    group: [
      sequelize.fn('DATE', sequelize.col('created_at')),
      'emoji',
      'target_type'
    ],
    order: [[sequelize.literal('date'), 'ASC']]
  });
};

Reaction.getMostReactedUsers = function(timeframe = '30 days', limit = 10) {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      created_at: { [sequelize.Op.gte]: since }
    },
    attributes: [
      'user_id',
      [sequelize.fn('COUNT', sequelize.col('id')), 'reaction_count'],
      [sequelize.fn('COUNT', sequelize.fn('DISTINCT', sequelize.col('target_id'))), 'unique_targets']
    ],
    group: ['user_id'],
    order: [[sequelize.literal('reaction_count'), 'DESC']],
    limit,
    include: [{
      model: require('./User'),
      as: 'User',
      attributes: ['id', 'name', 'avatar_url']
    }]
  });
};

Reaction.bulkToggle = async function(userId, reactions) {
  const results = [];
  
  for (const { targetType, targetId, emoji, intensity } of reactions) {
    try {
      const result = await this.toggleReaction(userId, targetType, targetId, emoji, intensity);
      results.push({ targetType, targetId, emoji, ...result });
    } catch (error) {
      results.push({ targetType, targetId, emoji, error: error.message });
    }
  }
  
  return results;
};

Reaction.getEmojiStats = function(targetType = null, timeframe = '30 days') {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  const whereClause = {
    created_at: { [sequelize.Op.gte]: since }
  };
  
  if (targetType) {
    whereClause.target_type = targetType;
  }
  
  return this.findAll({
    where: whereClause,
    attributes: [
      'emoji',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      [sequelize.fn('AVG', sequelize.col('intensity')), 'avg_intensity']
    ],
    group: ['emoji'],
    order: [[sequelize.literal('count'), 'DESC']]
  });
};

module.exports = Reaction;