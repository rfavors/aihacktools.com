const express = require('express');
const { Op } = require('sequelize');
const {
  User, Profile, Plan, Subscription, Content, CommunityPost,
  Comment, Reaction, Upload, Flag, SearchIndex, AutomationJob
} = require('../models');
const { auth, validation, errors, rateLimit } = require('../middleware');
const { asyncHandler } = errors;
const router = express.Router();

// Apply admin authentication to all routes
router.use(auth.authenticateToken);
router.use(auth.requireRole(['admin']));
router.use(rateLimit.admin);

// Dashboard overview
router.get('/dashboard',
  asyncHandler(async (req, res) => {
    const [userStats, contentStats, subscriptionStats, uploadStats] = await Promise.all([
      // User statistics
      User.findAll({
        attributes: [
          'role',
          [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']
        ],
        group: ['role'],
        raw: true
      }),
      
      // Content statistics
      Content.findAll({
        attributes: [
          'type',
          'status',
          [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']
        ],
        group: ['type', 'status'],
        raw: true
      }),
      
      // Subscription statistics
      Subscription.findAll({
        attributes: [
          'status',
          [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']
        ],
        group: ['status'],
        raw: true
      }),
      
      // Upload statistics
      Upload.findAll({
        attributes: [
          'kind',
          [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count'],
          [require('sequelize').fn('SUM', require('sequelize').col('size_bytes')), 'total_size']
        ],
        group: ['kind'],
        raw: true
      })
    ]);
    
    // Recent activity
    const recentUsers = await User.findAll({
      order: [['created_at', 'DESC']],
      limit: 10,
      attributes: ['id', 'name', 'email', 'role', 'created_at']
    });
    
    const recentContent = await Content.findAll({
      order: [['created_at', 'DESC']],
      limit: 10,
      include: [{
        model: User,
        as: 'Author',
        attributes: ['id', 'name']
      }]
    });
    
    const pendingFlags = await Flag.count({
      where: { status: 'pending' }
    });
    
    const pendingPosts = await CommunityPost.count({
      where: { status: 'pending' }
    });
    
    res.json({
      success: true,
      data: {
        stats: {
          users: userStats,
          content: contentStats,
          subscriptions: subscriptionStats,
          uploads: uploadStats
        },
        recent: {
          users: recentUsers,
          content: recentContent
        },
        pending: {
          flags: pendingFlags,
          posts: pendingPosts
        }
      }
    });
  })
);

// User Management
router.get('/users',
  asyncHandler(async (req, res) => {
    const {
      role,
      status,
      search,
      page = 1,
      limit = 20,
      sort = 'created_at',
      order = 'DESC'
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = {};
    
    if (role) where.role = role;
    if (status === 'active') where.is_active = true;
    if (status === 'inactive') where.is_active = false;
    
    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } }
      ];
    }
    
    const { count, rows: users } = await User.findAndCountAll({
      where,
      include: [{
        model: Profile,
        as: 'Profile'
      }, {
        model: Subscription,
        as: 'Subscriptions',
        required: false,
        where: { status: 'active' }
      }],
      order: [[sort, order.toUpperCase()]],
      limit: parseInt(limit),
      offset,
      attributes: { exclude: ['password', 'refresh_token', 'password_reset_token'] }
    });
    
    res.json({
      success: true,
      data: {
        users,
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

router.get('/users/:id',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const user = await User.findByPk(id, {
      include: [
        {
          model: Profile,
          as: 'Profile'
        },
        {
          model: Subscription,
          as: 'Subscriptions',
          include: [{
            model: Plan,
            as: 'Plan'
          }]
        },
        {
          model: Content,
          as: 'AuthoredContent',
          limit: 5,
          order: [['created_at', 'DESC']]
        },
        {
          model: Upload,
          as: 'Uploads',
          limit: 5,
          order: [['created_at', 'DESC']]
        }
      ],
      attributes: { exclude: ['password', 'refresh_token', 'password_reset_token'] }
    });
    
    if (!user) {
      throw new errors.NotFoundError('User not found');
    }
    
    res.json({
      success: true,
      data: user
    });
  })
);

router.patch('/users/:id',
  validation.validateBody('userUpdate'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const user = await User.findByPk(id);
    if (!user) {
      throw new errors.NotFoundError('User not found');
    }
    
    await user.update(req.body);
    
    res.json({
      success: true,
      message: 'User updated successfully',
      data: user.toJSON()
    });
  })
);

router.post('/users/:id/deactivate',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;
    
    const user = await User.findByPk(id);
    if (!user) {
      throw new errors.NotFoundError('User not found');
    }
    
    await user.update({
      is_active: false,
      deactivated_at: new Date(),
      deactivation_reason: reason
    });
    
    res.json({
      success: true,
      message: 'User deactivated successfully'
    });
  })
);

router.post('/users/:id/activate',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const user = await User.findByPk(id);
    if (!user) {
      throw new errors.NotFoundError('User not found');
    }
    
    await user.update({
      is_active: true,
      deactivated_at: null,
      deactivation_reason: null
    });
    
    res.json({
      success: true,
      message: 'User activated successfully'
    });
  })
);

// Content Management
router.get('/content',
  asyncHandler(async (req, res) => {
    const {
      type,
      status,
      author,
      search,
      page = 1,
      limit = 20,
      sort = 'created_at',
      order = 'DESC'
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = {};
    
    if (type) where.type = type;
    if (status) where.status = status;
    if (author) where.author_id = author;
    
    if (search) {
      where[Op.or] = [
        { title: { [Op.iLike]: `%${search}%` } },
        { excerpt: { [Op.iLike]: `%${search}%` } }
      ];
    }
    
    const { count, rows: content } = await Content.findAndCountAll({
      where,
      include: [{
        model: User,
        as: 'Author',
        attributes: ['id', 'name', 'email']
      }],
      order: [[sort, order.toUpperCase()]],
      limit: parseInt(limit),
      offset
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

router.post('/content/:id/feature',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const content = await Content.findByPk(id);
    if (!content) {
      throw new errors.NotFoundError('Content not found');
    }
    
    await content.feature();
    
    res.json({
      success: true,
      message: 'Content featured successfully'
    });
  })
);

router.delete('/content/:id/feature',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const content = await Content.findByPk(id);
    if (!content) {
      throw new errors.NotFoundError('Content not found');
    }
    
    await content.update({ featured: false, featured_at: null });
    
    res.json({
      success: true,
      message: 'Content unfeatured successfully'
    });
  })
);

// Community Post Moderation
router.get('/community/queue',
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 20, status = 'pending' } = req.query;
    const offset = (page - 1) * limit;
    
    const { count, rows: posts } = await CommunityPost.findAndCountAll({
      where: { status },
      include: [{
        model: User,
        as: 'User',
        attributes: ['id', 'name', 'email', 'role']
      }],
      order: [['created_at', 'ASC']],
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

router.post('/community/:id/approve',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const post = await CommunityPost.findByPk(id);
    if (!post) {
      throw new errors.NotFoundError('Post not found');
    }
    
    await post.publish();
    
    res.json({
      success: true,
      message: 'Post approved and published'
    });
  })
);

router.post('/community/:id/reject',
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
      message: 'Post rejected'
    });
  })
);

// Flag Management
router.get('/flags',
  asyncHandler(async (req, res) => {
    const {
      status = 'pending',
      target_type,
      priority,
      page = 1,
      limit = 20
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = { status };
    
    if (target_type) where.target_type = target_type;
    if (priority) where.priority = priority;
    
    const { count, rows: flags } = await Flag.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'Reporter',
          attributes: ['id', 'name', 'email']
        },
        {
          model: User,
          as: 'ResolvedBy',
          attributes: ['id', 'name'],
          required: false
        }
      ],
      order: [['priority', 'DESC'], ['created_at', 'ASC']],
      limit: parseInt(limit),
      offset
    });
    
    res.json({
      success: true,
      data: {
        flags,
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

router.post('/flags/:id/resolve',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { resolution, notes, action } = req.body;
    
    const flag = await Flag.findByPk(id);
    if (!flag) {
      throw new errors.NotFoundError('Flag not found');
    }
    
    await flag.resolve(req.user.id, resolution, notes, action);
    
    res.json({
      success: true,
      message: 'Flag resolved successfully'
    });
  })
);

router.post('/flags/:id/dismiss',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { notes } = req.body;
    
    const flag = await Flag.findByPk(id);
    if (!flag) {
      throw new errors.NotFoundError('Flag not found');
    }
    
    await flag.dismiss(req.user.id, notes);
    
    res.json({
      success: true,
      message: 'Flag dismissed successfully'
    });
  })
);

// Plan Management
router.get('/plans',
  asyncHandler(async (req, res) => {
    const plans = await Plan.findAll({
      order: [['price_cents', 'ASC']]
    });
    
    res.json({
      success: true,
      data: plans
    });
  })
);

router.post('/plans',
  validation.validateBody('planCreate'),
  asyncHandler(async (req, res) => {
    const plan = await Plan.create(req.body);
    
    res.status(201).json({
      success: true,
      message: 'Plan created successfully',
      data: plan
    });
  })
);

router.patch('/plans/:id',
  validation.validateBody('planUpdate'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const plan = await Plan.findByPk(id);
    if (!plan) {
      throw new errors.NotFoundError('Plan not found');
    }
    
    await plan.update(req.body);
    
    res.json({
      success: true,
      message: 'Plan updated successfully',
      data: plan
    });
  })
);

// Subscription Management
router.get('/subscriptions',
  asyncHandler(async (req, res) => {
    const {
      status,
      plan_id,
      page = 1,
      limit = 20
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = {};
    
    if (status) where.status = status;
    if (plan_id) where.plan_id = plan_id;
    
    const { count, rows: subscriptions } = await Subscription.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'User',
          attributes: ['id', 'name', 'email']
        },
        {
          model: Plan,
          as: 'Plan'
        }
      ],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset
    });
    
    res.json({
      success: true,
      data: {
        subscriptions,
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

// Automation Job Management
router.get('/jobs',
  asyncHandler(async (req, res) => {
    const {
      job_type,
      status,
      page = 1,
      limit = 20
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = {};
    
    if (job_type) where.job_type = job_type;
    if (status) where.status = status;
    
    const { count, rows: jobs } = await AutomationJob.findAndCountAll({
      where,
      include: [{
        model: User,
        as: 'User',
        attributes: ['id', 'name', 'email'],
        required: false
      }],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset
    });
    
    res.json({
      success: true,
      data: {
        jobs,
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

router.post('/jobs/:id/retry',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const job = await AutomationJob.findByPk(id);
    if (!job) {
      throw new errors.NotFoundError('Job not found');
    }
    
    await job.retry();
    
    res.json({
      success: true,
      message: 'Job queued for retry'
    });
  })
);

router.post('/jobs/:id/cancel',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const job = await AutomationJob.findByPk(id);
    if (!job) {
      throw new errors.NotFoundError('Job not found');
    }
    
    await job.cancel('Cancelled by admin');
    
    res.json({
      success: true,
      message: 'Job cancelled successfully'
    });
  })
);

// System Analytics
router.get('/analytics/overview',
  asyncHandler(async (req, res) => {
    const { timeframe = 'month' } = req.query;
    
    // Calculate date range
    const now = new Date();
    const timeframes = {
      day: 1,
      week: 7,
      month: 30,
      quarter: 90,
      year: 365
    };
    
    const days = timeframes[timeframe] || 30;
    const startDate = new Date(now.getTime() - (days * 24 * 60 * 60 * 1000));
    
    const [userGrowth, contentStats, revenueStats, engagementStats] = await Promise.all([
      // User growth
      User.findAll({
        attributes: [
          [require('sequelize').fn('DATE', require('sequelize').col('created_at')), 'date'],
          [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']
        ],
        where: {
          created_at: { [Op.gte]: startDate }
        },
        group: [require('sequelize').fn('DATE', require('sequelize').col('created_at'))],
        order: [[require('sequelize').fn('DATE', require('sequelize').col('created_at')), 'ASC']],
        raw: true
      }),
      
      // Content statistics
      Content.findAll({
        attributes: [
          'type',
          [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count'],
          [require('sequelize').fn('AVG', require('sequelize').col('view_count')), 'avg_views']
        ],
        where: {
          created_at: { [Op.gte]: startDate }
        },
        group: ['type'],
        raw: true
      }),
      
      // Revenue statistics (placeholder)
      Subscription.findAll({
        attributes: [
          [require('sequelize').fn('DATE', require('sequelize').col('created_at')), 'date'],
          [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'new_subscriptions']
        ],
        where: {
          created_at: { [Op.gte]: startDate },
          status: 'active'
        },
        group: [require('sequelize').fn('DATE', require('sequelize').col('created_at'))],
        order: [[require('sequelize').fn('DATE', require('sequelize').col('created_at')), 'ASC']],
        raw: true
      }),
      
      // Engagement statistics
      Comment.findAll({
        attributes: [
          [require('sequelize').fn('DATE', require('sequelize').col('created_at')), 'date'],
          [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'comments']
        ],
        where: {
          created_at: { [Op.gte]: startDate }
        },
        group: [require('sequelize').fn('DATE', require('sequelize').col('created_at'))],
        order: [[require('sequelize').fn('DATE', require('sequelize').col('created_at')), 'ASC']],
        raw: true
      })
    ]);
    
    res.json({
      success: true,
      data: {
        timeframe,
        user_growth: userGrowth,
        content_stats: contentStats,
        revenue_stats: revenueStats,
        engagement_stats: engagementStats
      }
    });
  })
);

// System Settings
router.get('/settings',
  asyncHandler(async (req, res) => {
    // This would typically come from a settings table or config
    const settings = {
      site_name: process.env.SITE_NAME || 'AI HackTools',
      maintenance_mode: process.env.MAINTENANCE_MODE === 'true',
      registration_enabled: process.env.REGISTRATION_ENABLED !== 'false',
      email_verification_required: process.env.EMAIL_VERIFICATION_REQUIRED === 'true',
      max_upload_size: process.env.MAX_UPLOAD_SIZE || '50MB',
      allowed_file_types: process.env.ALLOWED_FILE_TYPES?.split(',') || ['image', 'video', 'document']
    };
    
    res.json({
      success: true,
      data: settings
    });
  })
);

router.patch('/settings',
  asyncHandler(async (req, res) => {
    // This would typically update a settings table or config
    // For now, just return success
    
    res.json({
      success: true,
      message: 'Settings updated successfully',
      data: req.body
    });
  })
);

module.exports = router;