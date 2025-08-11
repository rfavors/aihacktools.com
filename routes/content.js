const express = require('express');
const { Op } = require('sequelize');
const { Content, User, Comment, Reaction, Upload, SearchIndex } = require('../models');
const { auth, validation, errors, rateLimit } = require('../middleware');
const { asyncHandler } = errors;
const router = express.Router();

// Get all content with filtering and pagination
router.get('/',
  rateLimit.general,
  asyncHandler(async (req, res) => {
    const {
      type,
      category,
      difficulty,
      tags,
      status = 'published',
      featured,
      page = 1,
      limit = 20,
      sort = 'created_at',
      order = 'DESC',
      search
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = {};
    
    // Build where conditions
    if (type) where.type = type;
    if (category) where.category = category;
    if (difficulty) where.difficulty = difficulty;
    if (featured !== undefined) where.featured = featured === 'true';
    
    // Status filtering based on user role
    if (req.user?.role === 'admin' || req.user?.role === 'moderator') {
      if (status) where.status = status;
    } else {
      where.status = 'published';
    }
    
    // Tags filtering
    if (tags) {
      const tagArray = tags.split(',').map(tag => tag.trim());
      where.tags = {
        [Op.overlap]: tagArray
      };
    }
    
    // Search filtering
    if (search) {
      where[Op.or] = [
        { title: { [Op.iLike]: `%${search}%` } },
        { excerpt: { [Op.iLike]: `%${search}%` } },
        { tags: { [Op.overlap]: [search] } }
      ];
    }
    
    const { count, rows: content } = await Content.findAndCountAll({
      where,
      include: [{
        model: User,
        as: 'Author',
        attributes: ['id', 'name', 'avatar_url']
      }],
      order: [[sort, order.toUpperCase()]],
      limit: parseInt(limit),
      offset,
      distinct: true
    });
    
    res.json({
      success: true,
      data: {
        content,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: count,
          pages: Math.ceil(count / limit)
        }
      }
    });
  })
);

// Get content by slug
router.get('/:slug',
  rateLimit.general,
  auth.optionalAuth,
  asyncHandler(async (req, res) => {
    const { slug } = req.params;
    
    const content = await Content.findOne({
      where: { slug },
      include: [
        {
          model: User,
          as: 'Author',
          attributes: ['id', 'name', 'avatar_url', 'role']
        },
        {
          model: Comment,
          as: 'Comments',
          where: { status: 'visible' },
          required: false,
          include: [{
            model: User,
            as: 'User',
            attributes: ['id', 'name', 'avatar_url']
          }],
          order: [['created_at', 'ASC']]
        },
        {
          model: Reaction,
          as: 'Reactions',
          include: [{
            model: User,
            as: 'User',
            attributes: ['id', 'name']
          }]
        }
      ]
    });
    
    if (!content) {
      throw new errors.NotFoundError('Content not found');
    }
    
    // Check if user can access this content
    if (content.status !== 'published') {
      if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'moderator' && req.user.id !== content.author_id)) {
        throw new errors.NotFoundError('Content not found');
      }
    }
    
    // Check if content requires paid access
    if (content.requires_paid_access && (!req.user || !req.user.hasPaidAccess())) {
      return res.json({
        success: true,
        data: {
          ...content.toJSON(),
          body_md: content.excerpt || content.body_md.substring(0, 500) + '...',
          body_html: null,
          assets: null,
          requires_upgrade: true
        }
      });
    }
    
    // Increment view count
    await content.increment('view_count');
    
    // Get user's reaction if authenticated
    let userReaction = null;
    if (req.user) {
      userReaction = await Reaction.findOne({
        where: {
          content_id: content.id,
          user_id: req.user.id
        }
      });
    }
    
    res.json({
      success: true,
      data: {
        ...content.toJSON(),
        user_reaction: userReaction?.emoji || null,
        can_edit: req.user && (req.user.id === content.author_id || req.user.role === 'admin'),
        can_moderate: req.user && (req.user.role === 'admin' || req.user.role === 'moderator')
      }
    });
  })
);

// Create new content
router.post('/',
  auth.authenticateToken,
  auth.requireRole(['admin']),
  rateLimit.content,
  validation.validateBody('contentCreate'),
  asyncHandler(async (req, res) => {
    const contentData = {
      ...req.body,
      author_id: req.user.id
    };
    
    const content = await Content.create(contentData);
    
    // Create search index entry
    await SearchIndex.create({
      content_type: 'content',
      content_id: content.id,
      title: content.title,
      body: content.body_md,
      excerpt: content.excerpt,
      tags: content.tags,
      category: content.category,
      author_id: content.author_id,
      status: content.status,
      published_at: content.published_at
    });
    
    res.status(201).json({
      success: true,
      message: 'Content created successfully',
      data: content
    });
  })
);

// Update content
router.patch('/:id',
  auth.authenticateToken,
  auth.requireOwnershipOrModerator('Content'),
  validation.validateBody('contentUpdate'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const content = await Content.findByPk(id);
    if (!content) {
      throw new errors.NotFoundError('Content not found');
    }
    
    await content.update(req.body);
    
    // Update search index
    await SearchIndex.update({
      title: content.title,
      body: content.body_md,
      excerpt: content.excerpt,
      tags: content.tags,
      category: content.category,
      status: content.status,
      published_at: content.published_at
    }, {
      where: {
        content_type: 'content',
        content_id: content.id
      }
    });
    
    res.json({
      success: true,
      message: 'Content updated successfully',
      data: content
    });
  })
);

// Delete content
router.delete('/:id',
  auth.authenticateToken,
  auth.requireOwnershipOrModerator('Content'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const content = await Content.findByPk(id);
    if (!content) {
      throw new errors.NotFoundError('Content not found');
    }
    
    await content.destroy();
    
    // Remove from search index
    await SearchIndex.destroy({
      where: {
        content_type: 'content',
        content_id: id
      }
    });
    
    res.json({
      success: true,
      message: 'Content deleted successfully'
    });
  })
);

// Publish content
router.post('/:id/publish',
  auth.authenticateToken,
  auth.requireOwnershipOrModerator('Content'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const content = await Content.findByPk(id);
    if (!content) {
      throw new errors.NotFoundError('Content not found');
    }
    
    await content.publish();
    
    res.json({
      success: true,
      message: 'Content published successfully',
      data: content
    });
  })
);

// Feature content
router.post('/:id/feature',
  auth.authenticateToken,
  auth.requireRole(['admin', 'moderator']),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const content = await Content.findByPk(id);
    if (!content) {
      throw new errors.NotFoundError('Content not found');
    }
    
    await content.feature();
    
    res.json({
      success: true,
      message: 'Content featured successfully',
      data: content
    });
  })
);

// Unfeature content
router.delete('/:id/feature',
  auth.authenticateToken,
  auth.requireRole(['admin', 'moderator']),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const content = await Content.findByPk(id);
    if (!content) {
      throw new errors.NotFoundError('Content not found');
    }
    
    await content.update({ featured: false, featured_at: null });
    
    res.json({
      success: true,
      message: 'Content unfeatured successfully',
      data: content
    });
  })
);

// Add reaction to content
router.post('/:id/reactions',
  auth.authenticateToken,
  validation.validateBody('reactionCreate'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { emoji } = req.body;
    
    const content = await Content.findByPk(id);
    if (!content) {
      throw new errors.NotFoundError('Content not found');
    }
    
    // Check if user already reacted
    const existingReaction = await Reaction.findOne({
      where: {
        content_id: id,
        user_id: req.user.id
      }
    });
    
    if (existingReaction) {
      if (existingReaction.emoji === emoji) {
        // Remove reaction if same emoji
        await existingReaction.destroy();
        await content.decrementReactionCount(emoji);
        
        return res.json({
          success: true,
          message: 'Reaction removed',
          data: { action: 'removed', emoji }
        });
      } else {
        // Update reaction if different emoji
        await content.decrementReactionCount(existingReaction.emoji);
        await existingReaction.update({ emoji });
        await content.incrementReactionCount(emoji);
        
        return res.json({
          success: true,
          message: 'Reaction updated',
          data: { action: 'updated', emoji }
        });
      }
    }
    
    // Create new reaction
    await Reaction.create({
      content_id: id,
      user_id: req.user.id,
      emoji
    });
    
    await content.incrementReactionCount(emoji);
    
    res.json({
      success: true,
      message: 'Reaction added',
      data: { action: 'added', emoji }
    });
  })
);

// Get content reactions
router.get('/:id/reactions',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const reactions = await Reaction.findAll({
      where: { content_id: id },
      include: [{
        model: User,
        as: 'User',
        attributes: ['id', 'name', 'avatar_url']
      }],
      order: [['created_at', 'DESC']]
    });
    
    // Group reactions by emoji
    const groupedReactions = reactions.reduce((acc, reaction) => {
      if (!acc[reaction.emoji]) {
        acc[reaction.emoji] = {
          emoji: reaction.emoji,
          count: 0,
          users: []
        };
      }
      acc[reaction.emoji].count++;
      acc[reaction.emoji].users.push(reaction.User);
      return acc;
    }, {});
    
    res.json({
      success: true,
      data: {
        reactions: Object.values(groupedReactions),
        total: reactions.length
      }
    });
  })
);

// Get content comments
router.get('/:id/comments',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    
    const { count, rows: comments } = await Comment.findAndCountAll({
      where: {
        content_id: id,
        status: 'visible'
      },
      include: [{
        model: User,
        as: 'User',
        attributes: ['id', 'name', 'avatar_url', 'role']
      }],
      order: [['created_at', 'ASC']],
      limit: parseInt(limit),
      offset
    });
    
    res.json({
      success: true,
      data: {
        comments,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: count,
          pages: Math.ceil(count / limit)
        }
      }
    });
  })
);

// Add comment to content
router.post('/:id/comments',
  auth.authenticateToken,
  auth.requirePaidAccess,
  validation.validateBody('commentCreate'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { body_md, parent_id, media_urls } = req.body;
    
    const content = await Content.findByPk(id);
    if (!content) {
      throw new errors.NotFoundError('Content not found');
    }
    
    const comment = await Comment.create({
      content_id: id,
      user_id: req.user.id,
      parent_id,
      body_md,
      media_urls: media_urls || []
    });
    
    // Increment comment count
    await content.increment('comment_count');
    
    // Load comment with user data
    const commentWithUser = await Comment.findByPk(comment.id, {
      include: [{
        model: User,
        as: 'User',
        attributes: ['id', 'name', 'avatar_url', 'role']
      }]
    });
    
    res.status(201).json({
      success: true,
      message: 'Comment added successfully',
      data: commentWithUser
    });
  })
);

// Get content categories
router.get('/meta/categories',
  asyncHandler(async (req, res) => {
    const categories = await Content.findAll({
      attributes: ['category'],
      where: {
        status: 'published',
        category: { [Op.ne]: null }
      },
      group: ['category'],
      raw: true
    });
    
    res.json({
      success: true,
      data: categories.map(c => c.category).filter(Boolean)
    });
  })
);

// Get content tags
router.get('/meta/tags',
  asyncHandler(async (req, res) => {
    const content = await Content.findAll({
      attributes: ['tags'],
      where: {
        status: 'published',
        tags: { [Op.ne]: null }
      },
      raw: true
    });
    
    const allTags = content.reduce((acc, item) => {
      if (item.tags && Array.isArray(item.tags)) {
        acc.push(...item.tags);
      }
      return acc;
    }, []);
    
    // Count tag frequency
    const tagCounts = allTags.reduce((acc, tag) => {
      acc[tag] = (acc[tag] || 0) + 1;
      return acc;
    }, {});
    
    // Sort by frequency
    const sortedTags = Object.entries(tagCounts)
      .sort(([,a], [,b]) => b - a)
      .map(([tag, count]) => ({ tag, count }));
    
    res.json({
      success: true,
      data: sortedTags
    });
  })
);

// Get featured content
router.get('/featured/all',
  asyncHandler(async (req, res) => {
    const { type, limit = 10 } = req.query;
    const where = {
      status: 'published',
      featured: true
    };
    
    if (type) where.type = type;
    
    const content = await Content.findAll({
      where,
      include: [{
        model: User,
        as: 'Author',
        attributes: ['id', 'name', 'avatar_url']
      }],
      order: [['featured_at', 'DESC']],
      limit: parseInt(limit)
    });
    
    res.json({
      success: true,
      data: content
    });
  })
);

// Get popular content
router.get('/popular/all',
  asyncHandler(async (req, res) => {
    const { type, timeframe = 'week', limit = 10 } = req.query;
    const where = { status: 'published' };
    
    if (type) where.type = type;
    
    // Add timeframe filter
    const timeframes = {
      day: 1,
      week: 7,
      month: 30,
      year: 365
    };
    
    if (timeframes[timeframe]) {
      const since = new Date();
      since.setDate(since.getDate() - timeframes[timeframe]);
      where.created_at = { [Op.gte]: since };
    }
    
    const content = await Content.findAll({
      where,
      include: [{
        model: User,
        as: 'Author',
        attributes: ['id', 'name', 'avatar_url']
      }],
      order: [
        ['view_count', 'DESC'],
        ['like_count', 'DESC'],
        ['comment_count', 'DESC']
      ],
      limit: parseInt(limit)
    });
    
    res.json({
      success: true,
      data: content
    });
  })
);

module.exports = router;