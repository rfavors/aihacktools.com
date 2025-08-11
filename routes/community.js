const express = require('express');
const { Op } = require('sequelize');
const { CommunityPost, User, Comment, Reaction, Upload, SearchIndex } = require('../models');
const { auth, validation, errors, rateLimit } = require('../middleware');
const { asyncHandler } = errors;
const router = express.Router();

// Get all community posts with filtering and pagination
router.get('/',
  rateLimit.general,
  asyncHandler(async (req, res) => {
    const {
      category,
      tags,
      status = 'published',
      featured,
      pinned,
      page = 1,
      limit = 20,
      sort = 'created_at',
      order = 'DESC',
      search,
      user_id
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = {};
    
    // Build where conditions
    if (category) where.category = category;
    if (featured !== undefined) where.featured = featured === 'true';
    if (pinned !== undefined) where.pinned = pinned === 'true';
    if (user_id) where.user_id = user_id;
    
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
        { body_md: { [Op.iLike]: `%${search}%` } },
        { tags: { [Op.overlap]: [search] } }
      ];
    }
    
    const { count, rows: posts } = await CommunityPost.findAndCountAll({
      where,
      include: [{
        model: User,
        as: 'User',
        attributes: ['id', 'name', 'avatar_url', 'role']
      }],
      order: [
        ['pinned', 'DESC'], // Pinned posts first
        [sort, order.toUpperCase()]
      ],
      limit: parseInt(limit),
      offset,
      distinct: true
    });
    
    res.json({
      success: true,
      data: {
        posts,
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

// Get community post by ID
router.get('/:id',
  rateLimit.general,
  auth.optionalAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const post = await CommunityPost.findByPk(id, {
      include: [
        {
          model: User,
          as: 'User',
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
            attributes: ['id', 'name', 'avatar_url', 'role']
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
    
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    // Check if user can access this post
    if (post.status !== 'published') {
      if (!req.user || (req.user.role !== 'admin' && req.user.role !== 'moderator' && req.user.id !== post.user_id)) {
        throw new errors.NotFoundError('Post not found');
      }
    }
    
    // Increment view count
    await post.increment('view_count');
    
    // Get user's reaction if authenticated
    let userReaction = null;
    if (req.user) {
      userReaction = await Reaction.findOne({
        where: {
          target_type: 'community_post',
          target_id: post.id,
          user_id: req.user.id
        }
      });
    }
    
    res.json({
      success: true,
      data: {
        ...post.toJSON(),
        user_reaction: userReaction?.emoji || null,
        can_edit: req.user && (req.user.id === post.user_id || req.user.role === 'admin'),
        can_moderate: req.user && (req.user.role === 'admin' || req.user.role === 'moderator')
      }
    });
  })
);

// Create new community post
router.post('/',
  auth.authenticateToken,
  auth.requirePaidAccess,
  rateLimit.content,
  validation.validateBody('communityPostCreate'),
  asyncHandler(async (req, res) => {
    const postData = {
      ...req.body,
      user_id: req.user.id,
      ip_address: req.ip,
      user_agent: req.get('User-Agent')
    };
    
    const post = await CommunityPost.create(postData);
    
    // Create search index entry
    await SearchIndex.create({
      content_type: 'community_post',
      content_id: post.id,
      title: post.title,
      body: post.body_md,
      tags: post.tags,
      category: post.category,
      author_id: post.user_id,
      status: post.status,
      published_at: post.status === 'published' ? post.created_at : null
    });
    
    // Load post with user data
    const postWithUser = await CommunityPost.findByPk(post.id, {
      include: [{
        model: User,
        as: 'User',
        attributes: ['id', 'name', 'avatar_url', 'role']
      }]
    });
    
    res.status(201).json({
      success: true,
      message: 'Post created successfully',
      data: postWithUser
    });
  })
);

// Update community post
router.patch('/:id',
  auth.authenticateToken,
  validation.validateBody('communityPostUpdate'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const post = await CommunityPost.findByPk(id);
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    // Check permissions
    if (req.user.id !== post.user_id && req.user.role !== 'admin' && req.user.role !== 'moderator') {
      throw new errors.ForbiddenError('You can only edit your own posts');
    }
    
    // Users can only edit certain fields
    const allowedFields = req.user.role === 'admin' || req.user.role === 'moderator' 
      ? Object.keys(req.body)
      : ['title', 'body_md', 'media_urls', 'youtube_url', 'tags', 'category'];
    
    const updateData = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    });
    
    await post.update(updateData);
    
    // Update search index
    await SearchIndex.update({
      title: post.title,
      body: post.body_md,
      tags: post.tags,
      category: post.category,
      status: post.status,
      published_at: post.status === 'published' ? (post.published_at || post.created_at) : null
    }, {
      where: {
        content_type: 'community_post',
        content_id: post.id
      }
    });
    
    res.json({
      success: true,
      message: 'Post updated successfully',
      data: post
    });
  })
);

// Delete community post
router.delete('/:id',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const post = await CommunityPost.findByPk(id);
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    // Check permissions
    if (req.user.id !== post.user_id && req.user.role !== 'admin' && req.user.role !== 'moderator') {
      throw new errors.ForbiddenError('You can only delete your own posts');
    }
    
    await post.destroy();
    
    // Remove from search index
    await SearchIndex.destroy({
      where: {
        content_type: 'community_post',
        content_id: id
      }
    });
    
    res.json({
      success: true,
      message: 'Post deleted successfully'
    });
  })
);

// Publish community post (moderator action)
router.post('/:id/publish',
  auth.authenticateToken,
  auth.requireRole(['admin', 'moderator']),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const post = await CommunityPost.findByPk(id);
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    await post.publish();
    
    res.json({
      success: true,
      message: 'Post published successfully',
      data: post
    });
  })
);

// Reject community post (moderator action)
router.post('/:id/reject',
  auth.authenticateToken,
  auth.requireRole(['admin', 'moderator']),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;
    
    const post = await CommunityPost.findByPk(id);
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    await post.reject(req.user.id, reason);
    
    res.json({
      success: true,
      message: 'Post rejected successfully',
      data: post
    });
  })
);

// Feature community post
router.post('/:id/feature',
  auth.authenticateToken,
  auth.requireRole(['admin', 'moderator']),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const post = await CommunityPost.findByPk(id);
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    await post.feature();
    
    res.json({
      success: true,
      message: 'Post featured successfully',
      data: post
    });
  })
);

// Unfeature community post
router.delete('/:id/feature',
  auth.authenticateToken,
  auth.requireRole(['admin', 'moderator']),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const post = await CommunityPost.findByPk(id);
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    await post.update({ featured: false, featured_at: null });
    
    res.json({
      success: true,
      message: 'Post unfeatured successfully',
      data: post
    });
  })
);

// Pin community post
router.post('/:id/pin',
  auth.authenticateToken,
  auth.requireRole(['admin', 'moderator']),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const post = await CommunityPost.findByPk(id);
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    await post.pin();
    
    res.json({
      success: true,
      message: 'Post pinned successfully',
      data: post
    });
  })
);

// Unpin community post
router.delete('/:id/pin',
  auth.authenticateToken,
  auth.requireRole(['admin', 'moderator']),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const post = await CommunityPost.findByPk(id);
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    await post.update({ pinned: false, pinned_at: null });
    
    res.json({
      success: true,
      message: 'Post unpinned successfully',
      data: post
    });
  })
);

// Add reaction to community post
router.post('/:id/reactions',
  auth.authenticateToken,
  validation.validateBody('reactionCreate'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { emoji } = req.body;
    
    const post = await CommunityPost.findByPk(id);
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    // Check if user already reacted
    const existingReaction = await Reaction.findOne({
      where: {
        target_type: 'community_post',
        target_id: id,
        user_id: req.user.id
      }
    });
    
    if (existingReaction) {
      if (existingReaction.emoji === emoji) {
        // Remove reaction if same emoji
        await existingReaction.destroy();
        await post.decrementReactionCount(emoji);
        
        return res.json({
          success: true,
          message: 'Reaction removed',
          data: { action: 'removed', emoji }
        });
      } else {
        // Update reaction if different emoji
        await post.decrementReactionCount(existingReaction.emoji);
        await existingReaction.update({ emoji });
        await post.incrementReactionCount(emoji);
        
        return res.json({
          success: true,
          message: 'Reaction updated',
          data: { action: 'updated', emoji }
        });
      }
    }
    
    // Create new reaction
    await Reaction.create({
      target_type: 'community_post',
      target_id: id,
      user_id: req.user.id,
      emoji
    });
    
    await post.incrementReactionCount(emoji);
    
    res.json({
      success: true,
      message: 'Reaction added',
      data: { action: 'added', emoji }
    });
  })
);

// Get community post reactions
router.get('/:id/reactions',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const reactions = await Reaction.findAll({
      where: {
        target_type: 'community_post',
        target_id: id
      },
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

// Get community post comments
router.get('/:id/comments',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    
    const { count, rows: comments } = await Comment.findAndCountAll({
      where: {
        target_type: 'community_post',
        target_id: id,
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

// Add comment to community post
router.post('/:id/comments',
  auth.authenticateToken,
  auth.requirePaidAccess,
  validation.validateBody('commentCreate'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { body_md, parent_id, media_urls } = req.body;
    
    const post = await CommunityPost.findByPk(id);
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    const comment = await Comment.create({
      target_type: 'community_post',
      target_id: id,
      user_id: req.user.id,
      parent_id,
      body_md,
      media_urls: media_urls || []
    });
    
    // Increment comment count
    await post.increment('comment_count');
    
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

// Get moderation queue
router.get('/moderation/queue',
  auth.authenticateToken,
  auth.requireRole(['admin', 'moderator']),
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 20, status = 'pending' } = req.query;
    const offset = (page - 1) * limit;
    
    const { count, rows: posts } = await CommunityPost.findAndCountAll({
      where: { status },
      include: [{
        model: User,
        as: 'User',
        attributes: ['id', 'name', 'avatar_url', 'role']
      }],
      order: [['created_at', 'ASC']], // Oldest first for moderation
      limit: parseInt(limit),
      offset
    });
    
    res.json({
      success: true,
      data: {
        posts,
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

// Get featured community posts
router.get('/featured/all',
  asyncHandler(async (req, res) => {
    const { limit = 10 } = req.query;
    
    const posts = await CommunityPost.findAll({
      where: {
        status: 'published',
        featured: true
      },
      include: [{
        model: User,
        as: 'User',
        attributes: ['id', 'name', 'avatar_url', 'role']
      }],
      order: [['featured_at', 'DESC']],
      limit: parseInt(limit)
    });
    
    res.json({
      success: true,
      data: posts
    });
  })
);

// Get popular community posts
router.get('/popular/all',
  asyncHandler(async (req, res) => {
    const { timeframe = 'week', limit = 10 } = req.query;
    const where = { status: 'published' };
    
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
    
    const posts = await CommunityPost.findAll({
      where,
      include: [{
        model: User,
        as: 'User',
        attributes: ['id', 'name', 'avatar_url', 'role']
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
      data: posts
    });
  })
);

module.exports = router;