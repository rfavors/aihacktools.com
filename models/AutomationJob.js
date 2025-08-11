const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const AutomationJob = sequelize.define('AutomationJob', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  job_type: {
    type: DataTypes.ENUM(
      'blog_publish',
      'image_generation',
      'content_indexing',
      'email_notification',
      'webhook_delivery',
      'data_sync',
      'content_moderation',
      'backup_creation',
      'analytics_processing',
      'user_onboarding',
      'subscription_sync',
      'skool_member_sync',
      'seo_optimization',
      'social_media_post',
      'content_recommendation'
    ),
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM(
      'pending',
      'running',
      'completed',
      'failed',
      'cancelled',
      'retrying',
      'scheduled'
    ),
    defaultValue: 'pending',
    allowNull: false
  },
  priority: {
    type: DataTypes.ENUM('low', 'normal', 'high', 'urgent'),
    defaultValue: 'normal',
    allowNull: false
  },
  source: {
    type: DataTypes.ENUM(
      'manual',
      'scheduled',
      'webhook',
      'api',
      'system',
      'zapier',
      'make',
      'n8n'
    ),
    defaultValue: 'system',
    allowNull: false
  },
  trigger_id: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'External trigger ID from automation platforms'
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    },
    comment: 'User who initiated the job (if applicable)'
  },
  target_type: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Type of target entity (content, user, etc.)'
  },
  target_id: {
    type: DataTypes.UUID,
    allowNull: true,
    comment: 'ID of target entity'
  },
  payload: {
    type: DataTypes.JSON,
    defaultValue: {},
    validate: {
      isValidPayload(value) {
        if (value && typeof value !== 'object') {
          throw new Error('Payload must be an object');
        }
      }
    },
    comment: 'Job-specific data and parameters'
  },
  result: {
    type: DataTypes.JSON,
    allowNull: true,
    comment: 'Job execution result data'
  },
  error_message: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  error_stack: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  retry_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0,
      max: 10
    }
  },
  max_retries: {
    type: DataTypes.INTEGER,
    defaultValue: 3,
    validate: {
      min: 0,
      max: 10
    }
  },
  retry_delay: {
    type: DataTypes.INTEGER,
    defaultValue: 60,
    validate: {
      min: 1
    },
    comment: 'Retry delay in seconds'
  },
  scheduled_at: {
    type: DataTypes.DATE,
    allowNull: true,
    comment: 'When the job should be executed'
  },
  started_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  completed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  duration_ms: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: {
      min: 0
    },
    comment: 'Job execution duration in milliseconds'
  },
  worker_id: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'ID of worker/process handling the job'
  },
  webhook_url: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      isUrl: true
    },
    comment: 'Webhook URL to call on completion'
  },
  webhook_secret: {
    type: DataTypes.STRING,
    allowNull: true,
    comment: 'Secret for webhook authentication'
  },
  dependencies: {
    type: DataTypes.JSON,
    defaultValue: [],
    comment: 'Job IDs that must complete before this job'
  },
  tags: {
    type: DataTypes.JSON,
    defaultValue: [],
    validate: {
      isValidTags(value) {
        if (!Array.isArray(value)) {
          throw new Error('Tags must be an array');
        }
        
        if (value.length > 20) {
          throw new Error('Maximum 20 tags allowed');
        }
      }
    }
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {},
    comment: 'Additional metadata for tracking and debugging'
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: true,
    comment: 'When the job expires and should be cancelled'
  }
}, {
  tableName: 'automation_jobs',
  indexes: [
    {
      fields: ['job_type']
    },
    {
      fields: ['status']
    },
    {
      fields: ['priority']
    },
    {
      fields: ['source']
    },
    {
      fields: ['user_id']
    },
    {
      fields: ['target_type', 'target_id']
    },
    {
      fields: ['scheduled_at']
    },
    {
      fields: ['created_at']
    },
    {
      fields: ['started_at']
    },
    {
      fields: ['completed_at']
    },
    {
      fields: ['expires_at']
    },
    {
      fields: ['worker_id']
    },
    {
      fields: ['trigger_id']
    },
    {
      fields: ['tags'],
      using: 'gin'
    },
    {
      fields: ['retry_count']
    }
  ],
  hooks: {
    beforeSave: (job) => {
      // Set scheduled_at to now if not provided and status is pending
      if (!job.scheduled_at && job.status === 'pending') {
        job.scheduled_at = new Date();
      }
      
      // Calculate duration if job is completed
      if (job.status === 'completed' && job.started_at && job.completed_at) {
        job.duration_ms = job.completed_at.getTime() - job.started_at.getTime();
      }
      
      // Set expires_at if not provided (default 24 hours)
      if (!job.expires_at) {
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 24);
        job.expires_at = expiresAt;
      }
    },
    
    afterUpdate: async (job) => {
      // Send webhook notification on completion
      if (job.changed('status') && ['completed', 'failed', 'cancelled'].includes(job.status)) {
        if (job.webhook_url) {
          await job.sendWebhook();
        }
      }
    }
  }
});

// Instance methods
AutomationJob.prototype.start = async function(workerId = null) {
  if (this.status !== 'pending' && this.status !== 'scheduled') {
    throw new Error(`Cannot start job in status: ${this.status}`);
  }
  
  this.status = 'running';
  this.started_at = new Date();
  if (workerId) {
    this.worker_id = workerId;
  }
  
  await this.save();
  return this;
};

AutomationJob.prototype.complete = async function(result = null) {
  if (this.status !== 'running') {
    throw new Error(`Cannot complete job in status: ${this.status}`);
  }
  
  this.status = 'completed';
  this.completed_at = new Date();
  if (result) {
    this.result = result;
  }
  
  await this.save();
  return this;
};

AutomationJob.prototype.fail = async function(error, shouldRetry = true) {
  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorStack = error instanceof Error ? error.stack : null;
  
  this.error_message = errorMessage;
  this.error_stack = errorStack;
  
  if (shouldRetry && this.retry_count < this.max_retries) {
    this.status = 'retrying';
    this.retry_count += 1;
    
    // Calculate next retry time with exponential backoff
    const delay = this.retry_delay * Math.pow(2, this.retry_count - 1);
    this.scheduled_at = new Date(Date.now() + delay * 1000);
  } else {
    this.status = 'failed';
    this.completed_at = new Date();
  }
  
  await this.save();
  return this;
};

AutomationJob.prototype.cancel = async function(reason = null) {
  if (['completed', 'failed', 'cancelled'].includes(this.status)) {
    throw new Error(`Cannot cancel job in status: ${this.status}`);
  }
  
  this.status = 'cancelled';
  this.completed_at = new Date();
  
  if (reason) {
    this.error_message = reason;
  }
  
  await this.save();
  return this;
};

AutomationJob.prototype.retry = async function() {
  if (this.status !== 'failed' && this.status !== 'retrying') {
    throw new Error(`Cannot retry job in status: ${this.status}`);
  }
  
  if (this.retry_count >= this.max_retries) {
    throw new Error('Maximum retries exceeded');
  }
  
  this.status = 'pending';
  this.retry_count += 1;
  this.scheduled_at = new Date();
  this.error_message = null;
  this.error_stack = null;
  
  await this.save();
  return this;
};

AutomationJob.prototype.reschedule = async function(scheduledAt) {
  if (['running', 'completed'].includes(this.status)) {
    throw new Error(`Cannot reschedule job in status: ${this.status}`);
  }
  
  this.status = 'scheduled';
  this.scheduled_at = scheduledAt;
  
  await this.save();
  return this;
};

AutomationJob.prototype.updateProgress = async function(progress, message = null) {
  if (!this.metadata) {
    this.metadata = {};
  }
  
  this.metadata.progress = Math.max(0, Math.min(100, progress));
  if (message) {
    this.metadata.progress_message = message;
  }
  this.metadata.last_update = new Date();
  
  await this.save();
  return this;
};

AutomationJob.prototype.addLog = async function(level, message, data = null) {
  if (!this.metadata) {
    this.metadata = {};
  }
  
  if (!this.metadata.logs) {
    this.metadata.logs = [];
  }
  
  this.metadata.logs.push({
    timestamp: new Date(),
    level,
    message,
    data
  });
  
  // Keep only last 100 log entries
  if (this.metadata.logs.length > 100) {
    this.metadata.logs = this.metadata.logs.slice(-100);
  }
  
  await this.save();
  return this;
};

AutomationJob.prototype.isExpired = function() {
  return this.expires_at && new Date() > this.expires_at;
};

AutomationJob.prototype.canRun = function() {
  if (this.isExpired()) {
    return false;
  }
  
  if (!['pending', 'scheduled', 'retrying'].includes(this.status)) {
    return false;
  }
  
  if (this.scheduled_at && new Date() < this.scheduled_at) {
    return false;
  }
  
  return true;
};

AutomationJob.prototype.getDuration = function() {
  if (this.duration_ms) {
    return this.duration_ms;
  }
  
  if (this.started_at) {
    const endTime = this.completed_at || new Date();
    return endTime.getTime() - this.started_at.getTime();
  }
  
  return null;
};

AutomationJob.prototype.sendWebhook = async function() {
  if (!this.webhook_url) {
    return;
  }
  
  try {
    const payload = {
      job_id: this.id,
      job_type: this.job_type,
      status: this.status,
      result: this.result,
      error_message: this.error_message,
      duration_ms: this.getDuration(),
      completed_at: this.completed_at,
      metadata: this.metadata
    };
    
    const headers = {
      'Content-Type': 'application/json',
      'User-Agent': 'AIHackTools-Automation/1.0'
    };
    
    if (this.webhook_secret) {
      const crypto = require('crypto');
      const signature = crypto
        .createHmac('sha256', this.webhook_secret)
        .update(JSON.stringify(payload))
        .digest('hex');
      headers['X-Signature-SHA256'] = `sha256=${signature}`;
    }
    
    // This would use a proper HTTP client like axios
    console.log(`Sending webhook to ${this.webhook_url}:`, payload);
    
    // await axios.post(this.webhook_url, payload, { headers });
    
  } catch (error) {
    console.error(`Failed to send webhook for job ${this.id}:`, error);
    
    await this.addLog('error', 'Webhook delivery failed', {
      webhook_url: this.webhook_url,
      error: error.message
    });
  }
};

// Class methods
AutomationJob.findPending = function(limit = 10) {
  return this.findAll({
    where: {
      status: ['pending', 'scheduled', 'retrying'],
      scheduled_at: {
        [sequelize.Op.lte]: new Date()
      },
      expires_at: {
        [sequelize.Op.gt]: new Date()
      }
    },
    order: [
      ['priority', 'DESC'],
      ['scheduled_at', 'ASC']
    ],
    limit
  });
};

AutomationJob.findRunning = function() {
  return this.findAll({
    where: {
      status: 'running'
    },
    order: [['started_at', 'ASC']]
  });
};

AutomationJob.findByType = function(jobType, options = {}) {
  return this.findAll({
    where: {
      job_type: jobType
    },
    order: [['created_at', 'DESC']],
    ...options
  });
};

AutomationJob.findByUser = function(userId, options = {}) {
  return this.findAll({
    where: {
      user_id: userId
    },
    order: [['created_at', 'DESC']],
    ...options
  });
};

AutomationJob.findByTarget = function(targetType, targetId, options = {}) {
  return this.findAll({
    where: {
      target_type: targetType,
      target_id: targetId
    },
    order: [['created_at', 'DESC']],
    ...options
  });
};

AutomationJob.findFailed = function(options = {}) {
  return this.findAll({
    where: {
      status: 'failed'
    },
    order: [['completed_at', 'DESC']],
    ...options
  });
};

AutomationJob.findExpired = function() {
  return this.findAll({
    where: {
      expires_at: {
        [sequelize.Op.lt]: new Date()
      },
      status: {
        [sequelize.Op.notIn]: ['completed', 'failed', 'cancelled']
      }
    }
  });
};

AutomationJob.getStats = function(timeframe = '24 hours') {
  const since = new Date();
  
  switch (timeframe) {
    case '1 hour':
      since.setHours(since.getHours() - 1);
      break;
    case '24 hours':
      since.setDate(since.getDate() - 1);
      break;
    case '7 days':
      since.setDate(since.getDate() - 7);
      break;
    case '30 days':
      since.setDate(since.getDate() - 30);
      break;
  }
  
  return this.findAll({
    where: {
      created_at: {
        [sequelize.Op.gte]: since
      }
    },
    attributes: [
      'job_type',
      'status',
      'source',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      [sequelize.fn('AVG', sequelize.col('duration_ms')), 'avg_duration'],
      [sequelize.fn('SUM', sequelize.col('retry_count')), 'total_retries']
    ],
    group: ['job_type', 'status', 'source']
  });
};

AutomationJob.getQueueStatus = function() {
  return this.findAll({
    attributes: [
      'status',
      'priority',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count']
    ],
    group: ['status', 'priority'],
    order: [['priority', 'DESC']]
  });
};

AutomationJob.cleanupCompleted = async function(olderThan = '7 days') {
  const cutoff = new Date();
  
  switch (olderThan) {
    case '1 day':
      cutoff.setDate(cutoff.getDate() - 1);
      break;
    case '7 days':
      cutoff.setDate(cutoff.getDate() - 7);
      break;
    case '30 days':
      cutoff.setDate(cutoff.getDate() - 30);
      break;
  }
  
  const deleted = await this.destroy({
    where: {
      status: ['completed', 'cancelled'],
      completed_at: {
        [sequelize.Op.lt]: cutoff
      }
    }
  });
  
  return deleted;
};

AutomationJob.cancelExpired = async function() {
  const expiredJobs = await this.findExpired();
  
  const results = [];
  for (const job of expiredJobs) {
    try {
      await job.cancel('Job expired');
      results.push({ id: job.id, success: true });
    } catch (error) {
      results.push({ id: job.id, success: false, error: error.message });
    }
  }
  
  return results;
};

AutomationJob.retryFailed = async function(jobType = null, maxAge = '1 hour') {
  const since = new Date();
  since.setHours(since.getHours() - 1);
  
  const whereConditions = {
    status: 'failed',
    completed_at: {
      [sequelize.Op.gte]: since
    },
    retry_count: {
      [sequelize.Op.lt]: sequelize.col('max_retries')
    }
  };
  
  if (jobType) {
    whereConditions.job_type = jobType;
  }
  
  const failedJobs = await this.findAll({
    where: whereConditions
  });
  
  const results = [];
  for (const job of failedJobs) {
    try {
      await job.retry();
      results.push({ id: job.id, success: true });
    } catch (error) {
      results.push({ id: job.id, success: false, error: error.message });
    }
  }
  
  return results;
};

AutomationJob.createBlogPublishJob = function(contentId, options = {}) {
  return this.create({
    job_type: 'blog_publish',
    target_type: 'content',
    target_id: contentId,
    priority: options.priority || 'normal',
    payload: {
      auto_generate_image: options.autoGenerateImage !== false,
      social_media_post: options.socialMediaPost !== false,
      notify_subscribers: options.notifySubscribers !== false,
      ...options.payload
    },
    scheduled_at: options.scheduledAt,
    webhook_url: options.webhookUrl,
    tags: ['blog', 'content', ...(options.tags || [])]
  });
};

AutomationJob.createImageGenerationJob = function(prompt, options = {}) {
  return this.create({
    job_type: 'image_generation',
    priority: options.priority || 'normal',
    payload: {
      prompt,
      model: options.model || 'dall-e-3',
      size: options.size || '1024x1024',
      quality: options.quality || 'standard',
      style: options.style || 'vivid',
      target_type: options.targetType,
      target_id: options.targetId,
      ...options.payload
    },
    user_id: options.userId,
    webhook_url: options.webhookUrl,
    tags: ['image', 'ai', ...(options.tags || [])]
  });
};

AutomationJob.createSkoolSyncJob = function(options = {}) {
  return this.create({
    job_type: 'skool_member_sync',
    priority: options.priority || 'normal',
    payload: {
      full_sync: options.fullSync || false,
      webhook_data: options.webhookData,
      ...options.payload
    },
    source: options.source || 'webhook',
    trigger_id: options.triggerId,
    webhook_url: options.webhookUrl,
    tags: ['skool', 'sync', 'members', ...(options.tags || [])]
  });
};

module.exports = AutomationJob;