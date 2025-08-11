const sequelize = require('../config/database');

// Import all models
const User = require('./User');
const Profile = require('./Profile');
const Plan = require('./Plan');
const Subscription = require('./Subscription');
const Content = require('./Content');
const Comment = require('./Comment');
const Reaction = require('./Reaction');
const Upload = require('./Upload');
const Flag = require('./Flag');
const CommunityPost = require('./CommunityPost');
const SearchIndex = require('./SearchIndex');
const AutomationJob = require('./AutomationJob');

// Define associations

// User associations
User.hasOne(Profile, {
  foreignKey: 'user_id',
  as: 'Profile',
  onDelete: 'CASCADE'
});

User.hasMany(Content, {
  foreignKey: 'author_id',
  as: 'AuthoredContent',
  onDelete: 'SET NULL'
});

User.hasMany(Comment, {
  foreignKey: 'user_id',
  as: 'Comments',
  onDelete: 'CASCADE'
});

User.hasMany(Reaction, {
  foreignKey: 'user_id',
  as: 'Reactions',
  onDelete: 'CASCADE'
});

User.hasMany(Upload, {
  foreignKey: 'owner_id',
  as: 'Uploads',
  onDelete: 'CASCADE'
});

User.hasMany(Flag, {
  foreignKey: 'reporter_id',
  as: 'ReportedFlags',
  onDelete: 'CASCADE'
});

User.hasMany(Flag, {
  foreignKey: 'resolved_by',
  as: 'ResolvedFlags',
  onDelete: 'SET NULL'
});

User.hasMany(CommunityPost, {
  foreignKey: 'user_id',
  as: 'CommunityPosts',
  onDelete: 'CASCADE'
});

User.hasMany(CommunityPost, {
  foreignKey: 'moderated_by',
  as: 'ModeratedPosts',
  onDelete: 'SET NULL'
});

User.hasMany(AutomationJob, {
  foreignKey: 'user_id',
  as: 'AutomationJobs',
  onDelete: 'SET NULL'
});

User.hasMany(Subscription, {
  foreignKey: 'user_id',
  as: 'Subscriptions',
  onDelete: 'CASCADE'
});

// Profile associations
Profile.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'User'
});

Profile.belongsTo(Plan, {
  foreignKey: 'plan_id',
  as: 'Plan'
});

// Plan associations
Plan.hasMany(Profile, {
  foreignKey: 'plan_id',
  as: 'Profiles',
  onDelete: 'SET NULL'
});

Plan.hasMany(Subscription, {
  foreignKey: 'plan_id',
  as: 'Subscriptions',
  onDelete: 'SET NULL'
});

// Subscription associations
Subscription.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'User'
});

Subscription.belongsTo(Plan, {
  foreignKey: 'plan_id',
  as: 'Plan'
});

// Content associations
Content.belongsTo(User, {
  foreignKey: 'author_id',
  as: 'Author'
});

Content.hasMany(Comment, {
  foreignKey: 'content_id',
  as: 'Comments',
  onDelete: 'CASCADE'
});

Content.hasMany(Reaction, {
  foreignKey: 'target_id',
  as: 'Reactions',
  scope: {
    target_type: 'content'
  },
  onDelete: 'CASCADE'
});

Content.hasMany(Flag, {
  foreignKey: 'target_id',
  as: 'Flags',
  scope: {
    target_type: 'content'
  },
  onDelete: 'CASCADE'
});

// Comment associations
Comment.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'User'
});

Comment.belongsTo(Content, {
  foreignKey: 'content_id',
  as: 'Content'
});

Comment.belongsTo(Comment, {
  foreignKey: 'parent_id',
  as: 'Parent'
});

Comment.hasMany(Comment, {
  foreignKey: 'parent_id',
  as: 'Replies',
  onDelete: 'CASCADE'
});

Comment.hasMany(Reaction, {
  foreignKey: 'target_id',
  as: 'Reactions',
  scope: {
    target_type: 'comment'
  },
  onDelete: 'CASCADE'
});

Comment.hasMany(Flag, {
  foreignKey: 'target_id',
  as: 'Flags',
  scope: {
    target_type: 'comment'
  },
  onDelete: 'CASCADE'
});

// Reaction associations
Reaction.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'User'
});

// Polymorphic associations for reactions
Reaction.belongsTo(Content, {
  foreignKey: 'target_id',
  as: 'Content',
  constraints: false,
  scope: {
    target_type: 'content'
  }
});

Reaction.belongsTo(Comment, {
  foreignKey: 'target_id',
  as: 'Comment',
  constraints: false,
  scope: {
    target_type: 'comment'
  }
});

// Upload associations
Upload.belongsTo(User, {
  foreignKey: 'owner_id',
  as: 'Owner'
});

// Flag associations
Flag.belongsTo(User, {
  foreignKey: 'reporter_id',
  as: 'Reporter'
});

Flag.belongsTo(User, {
  foreignKey: 'resolved_by',
  as: 'Resolver'
});

// Polymorphic associations for flags
Flag.belongsTo(Content, {
  foreignKey: 'target_id',
  as: 'Content',
  constraints: false,
  scope: {
    target_type: 'content'
  }
});

Flag.belongsTo(Comment, {
  foreignKey: 'target_id',
  as: 'Comment',
  constraints: false,
  scope: {
    target_type: 'comment'
  }
});

Flag.belongsTo(CommunityPost, {
  foreignKey: 'target_id',
  as: 'CommunityPost',
  constraints: false,
  scope: {
    target_type: 'community_post'
  }
});

// CommunityPost associations
CommunityPost.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'User'
});

CommunityPost.belongsTo(User, {
  foreignKey: 'moderated_by',
  as: 'Moderator'
});

CommunityPost.hasMany(Comment, {
  foreignKey: 'content_id',
  as: 'Comments',
  scope: {
    content_type: 'community_post'
  },
  onDelete: 'CASCADE'
});

CommunityPost.hasMany(Reaction, {
  foreignKey: 'target_id',
  as: 'Reactions',
  scope: {
    target_type: 'community_post'
  },
  onDelete: 'CASCADE'
});

CommunityPost.hasMany(Flag, {
  foreignKey: 'target_id',
  as: 'Flags',
  scope: {
    target_type: 'community_post'
  },
  onDelete: 'CASCADE'
});

// SearchIndex associations
SearchIndex.belongsTo(User, {
  foreignKey: 'author_id',
  as: 'Author'
});

// Polymorphic associations for search index
SearchIndex.belongsTo(Content, {
  foreignKey: 'content_id',
  as: 'Content',
  constraints: false,
  scope: {
    content_type: 'content'
  }
});

SearchIndex.belongsTo(CommunityPost, {
  foreignKey: 'content_id',
  as: 'CommunityPost',
  constraints: false,
  scope: {
    content_type: 'community_post'
  }
});

// AutomationJob associations
AutomationJob.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'User'
});

// Helper function to get target model for polymorphic associations
const getTargetModel = (targetType) => {
  switch (targetType) {
    case 'content':
      return Content;
    case 'comment':
      return Comment;
    case 'community_post':
      return CommunityPost;
    case 'user':
      return User;
    default:
      return null;
  }
};

// Helper function to sync all models
const syncModels = async (options = {}) => {
  try {
    // Test database connection
    await sequelize.authenticate();
    console.log('Database connection established successfully.');
    
    // Sync all models
    await sequelize.sync(options);
    console.log('All models synchronized successfully.');
    
    return true;
  } catch (error) {
    console.error('Failed to sync models:', error);
    throw error;
  }
};

// Helper function to create default data
const createDefaultData = async () => {
  try {
    // Create default plans
    const defaultPlans = await Plan.createDefaults();
    console.log('Default plans created:', defaultPlans.map(p => p.name));
    
    // Create admin user if it doesn't exist
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@aihacktools.com';
    const [adminUser, created] = await User.findOrCreate({
      where: { email: adminEmail },
      defaults: {
        name: 'Admin User',
        email: adminEmail,
        password: process.env.ADMIN_PASSWORD || 'admin123',
        role: 'admin',
        email_verified: true,
        is_active: true
      }
    });
    
    if (created) {
      console.log('Admin user created:', adminUser.email);
      
      // Create admin profile
      await Profile.create({
        user_id: adminUser.id,
        handle: 'admin',
        bio: 'System Administrator',
        onboarding_completed: true
      });
    }
    
    return true;
  } catch (error) {
    console.error('Failed to create default data:', error);
    throw error;
  }
};

// Export all models and utilities
module.exports = {
  sequelize,
  
  // Models
  User,
  Profile,
  Plan,
  Subscription,
  Content,
  Comment,
  Reaction,
  Upload,
  Flag,
  CommunityPost,
  SearchIndex,
  AutomationJob,
  
  // Utilities
  getTargetModel,
  syncModels,
  createDefaultData
};