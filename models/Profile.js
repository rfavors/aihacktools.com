const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Profile = sequelize.define('Profile', {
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
  handle: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true,
    validate: {
      len: [3, 30],
      is: /^[a-zA-Z0-9_-]+$/
    }
  },
  bio: {
    type: DataTypes.TEXT,
    allowNull: true,
    validate: {
      len: [0, 500]
    }
  },
  location: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      len: [0, 100]
    }
  },
  website: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      isUrl: true
    }
  },
  links: {
    type: DataTypes.JSON,
    defaultValue: {},
    validate: {
      isValidLinks(value) {
        if (value && typeof value === 'object') {
          const allowedPlatforms = ['twitter', 'linkedin', 'github', 'youtube', 'instagram', 'tiktok', 'discord'];
          for (const [platform, url] of Object.entries(value)) {
            if (!allowedPlatforms.includes(platform)) {
              throw new Error(`Invalid platform: ${platform}`);
            }
            if (url && typeof url !== 'string') {
              throw new Error(`Invalid URL for ${platform}`);
            }
          }
        }
      }
    }
  },
  plan_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'plans',
      key: 'id'
    }
  },
  skills: {
    type: DataTypes.JSON,
    defaultValue: [],
    validate: {
      isValidSkills(value) {
        if (value && Array.isArray(value)) {
          if (value.length > 20) {
            throw new Error('Maximum 20 skills allowed');
          }
          value.forEach(skill => {
            if (typeof skill !== 'string' || skill.length > 50) {
              throw new Error('Each skill must be a string with max 50 characters');
            }
          });
        }
      }
    }
  },
  interests: {
    type: DataTypes.JSON,
    defaultValue: [],
    validate: {
      isValidInterests(value) {
        if (value && Array.isArray(value)) {
          if (value.length > 15) {
            throw new Error('Maximum 15 interests allowed');
          }
          value.forEach(interest => {
            if (typeof interest !== 'string' || interest.length > 50) {
              throw new Error('Each interest must be a string with max 50 characters');
            }
          });
        }
      }
    }
  },
  experience_level: {
    type: DataTypes.ENUM('beginner', 'intermediate', 'advanced', 'expert'),
    allowNull: true
  },
  notification_preferences: {
    type: DataTypes.JSON,
    defaultValue: {
      email_notifications: true,
      push_notifications: true,
      weekly_digest: true,
      comment_replies: true,
      new_content: false,
      community_posts: true,
      marketing_emails: false
    }
  },
  privacy_settings: {
    type: DataTypes.JSON,
    defaultValue: {
      profile_visibility: 'public',
      show_email: false,
      show_activity: true,
      show_saved_content: false,
      allow_direct_messages: true
    }
  },
  stats: {
    type: DataTypes.JSON,
    defaultValue: {
      total_downloads: 0,
      total_comments: 0,
      total_reactions: 0,
      total_posts: 0,
      reputation_score: 0,
      streak_days: 0,
      last_activity: null
    }
  },
  badges: {
    type: DataTypes.JSON,
    defaultValue: [],
    validate: {
      isValidBadges(value) {
        if (value && Array.isArray(value)) {
          const validBadges = [
            'early_adopter', 'contributor', 'helpful', 'expert', 'mentor',
            'content_creator', 'community_leader', 'streak_7', 'streak_30',
            'streak_100', 'downloads_100', 'downloads_1000', 'comments_50',
            'reactions_100', 'skool_member', 'verified'
          ];
          value.forEach(badge => {
            if (!validBadges.includes(badge)) {
              throw new Error(`Invalid badge: ${badge}`);
            }
          });
        }
      }
    }
  },
  onboarding_completed: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  last_seen: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'profiles',
  indexes: [
    {
      unique: true,
      fields: ['handle']
    },
    {
      fields: ['user_id']
    },
    {
      fields: ['experience_level']
    }
  ]
});

// Instance methods
Profile.prototype.updateStats = function(statType, increment = 1) {
  if (this.stats && typeof this.stats === 'object') {
    this.stats[statType] = (this.stats[statType] || 0) + increment;
    this.stats.last_activity = new Date();
    this.changed('stats', true);
  }
};

Profile.prototype.addBadge = function(badge) {
  if (!this.badges.includes(badge)) {
    this.badges.push(badge);
    this.changed('badges', true);
  }
};

Profile.prototype.removeBadge = function(badge) {
  const index = this.badges.indexOf(badge);
  if (index > -1) {
    this.badges.splice(index, 1);
    this.changed('badges', true);
  }
};

Profile.prototype.getPublicProfile = function() {
  const profile = this.toJSON();
  
  if (profile.privacy_settings?.profile_visibility === 'private') {
    return {
      handle: profile.handle,
      badges: profile.badges,
      experience_level: profile.experience_level
    };
  }
  
  if (!profile.privacy_settings?.show_activity) {
    delete profile.stats;
  }
  
  return profile;
};

module.exports = Profile;