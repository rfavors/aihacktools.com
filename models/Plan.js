const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Plan = sequelize.define('Plan', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      len: [2, 100]
    }
  },
  slug: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      is: /^[a-z0-9-]+$/
    }
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  price_cents: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  currency: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'USD',
    validate: {
      len: [3, 3],
      isUppercase: true
    }
  },
  interval: {
    type: DataTypes.ENUM('month', 'year', 'lifetime', 'free'),
    allowNull: false,
    defaultValue: 'month'
  },
  interval_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1,
    validate: {
      min: 1
    }
  },
  stripe_price_id: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true
  },
  stripe_product_id: {
    type: DataTypes.STRING,
    allowNull: true
  },
  trial_period_days: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: {
      min: 0,
      max: 365
    }
  },
  benefits: {
    type: DataTypes.JSON,
    defaultValue: {},
    validate: {
      isValidBenefits(value) {
        if (value && typeof value === 'object') {
          const requiredFields = ['downloads', 'comments', 'workspace', 'support'];
          const allowedFields = [
            'downloads', 'comments', 'workspace', 'support', 'priority_support',
            'early_access', 'exclusive_content', 'api_access', 'custom_branding',
            'analytics', 'team_features', 'advanced_search', 'export_data'
          ];
          
          for (const field of requiredFields) {
            if (!(field in value)) {
              throw new Error(`Missing required benefit: ${field}`);
            }
          }
          
          for (const field of Object.keys(value)) {
            if (!allowedFields.includes(field)) {
              throw new Error(`Invalid benefit: ${field}`);
            }
          }
        }
      }
    }
  },
  features: {
    type: DataTypes.JSON,
    defaultValue: [],
    validate: {
      isValidFeatures(value) {
        if (value && Array.isArray(value)) {
          if (value.length > 50) {
            throw new Error('Maximum 50 features allowed');
          }
          value.forEach(feature => {
            if (typeof feature !== 'string' || feature.length > 200) {
              throw new Error('Each feature must be a string with max 200 characters');
            }
          });
        }
      }
    }
  },
  limits: {
    type: DataTypes.JSON,
    defaultValue: {},
    validate: {
      isValidLimits(value) {
        if (value && typeof value === 'object') {
          const allowedLimits = [
            'downloads_per_month', 'comments_per_day', 'uploads_per_month',
            'workspace_items', 'api_calls_per_month', 'team_members',
            'storage_gb', 'bandwidth_gb'
          ];
          
          for (const [limit, val] of Object.entries(value)) {
            if (!allowedLimits.includes(limit)) {
              throw new Error(`Invalid limit: ${limit}`);
            }
            if (typeof val !== 'number' || val < 0) {
              throw new Error(`Limit ${limit} must be a non-negative number`);
            }
          }
        }
      }
    }
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  is_popular: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  is_featured: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  sort_order: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {}
  }
}, {
  tableName: 'plans',
  indexes: [
    {
      fields: ['is_active']
    },
    {
      fields: ['sort_order']
    },
    {
      fields: ['interval']
    },
    {
      unique: true,
      fields: ['stripe_price_id']
    }
  ]
});

// Instance methods
Plan.prototype.getDisplayPrice = function() {
  if (this.price_cents === 0) {
    return 'Free';
  }
  
  const price = (this.price_cents / 100).toFixed(2);
  const symbol = this.currency === 'USD' ? '$' : this.currency;
  
  let intervalText = '';
  switch (this.interval) {
    case 'month':
      intervalText = this.interval_count === 1 ? '/month' : `/${this.interval_count} months`;
      break;
    case 'year':
      intervalText = this.interval_count === 1 ? '/year' : `/${this.interval_count} years`;
      break;
    case 'lifetime':
      intervalText = ' (lifetime)';
      break;
    default:
      intervalText = '';
  }
  
  return `${symbol}${price}${intervalText}`;
};

Plan.prototype.getAnnualSavings = function(monthlyPlan) {
  if (!monthlyPlan || this.interval !== 'year' || monthlyPlan.interval !== 'month') {
    return null;
  }
  
  const annualCost = this.price_cents;
  const monthlyCostAnnualized = monthlyPlan.price_cents * 12;
  const savings = monthlyCostAnnualized - annualCost;
  const savingsPercentage = Math.round((savings / monthlyCostAnnualized) * 100);
  
  return {
    amount_cents: savings,
    percentage: savingsPercentage,
    display: `Save ${savingsPercentage}%`
  };
};

Plan.prototype.hasFeature = function(feature) {
  return this.features.includes(feature) || 
         (this.benefits && this.benefits[feature] === true);
};

Plan.prototype.getLimit = function(limitType) {
  return this.limits && this.limits[limitType] ? this.limits[limitType] : null;
};

Plan.prototype.canUpgradeTo = function(targetPlan) {
  if (!targetPlan || targetPlan.price_cents <= this.price_cents) {
    return false;
  }
  
  // Can't upgrade from lifetime to recurring
  if (this.interval === 'lifetime' && targetPlan.interval !== 'lifetime') {
    return false;
  }
  
  return true;
};

// Class methods
Plan.getDefaultPlans = function() {
  return [
    {
      name: 'Free',
      slug: 'free',
      description: 'Limited access to explore our content',
      price_cents: 0,
      interval: 'free',
      benefits: {
        downloads: false,
        comments: false,
        workspace: false,
        support: 'community'
      },
      features: [
        'Browse solutions library',
        'View prompt previews',
        'Read blog posts',
        'Community access'
      ],
      limits: {
        downloads_per_month: 0,
        comments_per_day: 0,
        workspace_items: 0
      }
    },
    {
      name: 'Pro Monthly',
      slug: 'pro-monthly',
      description: 'Full access to all AI HackTools content and features',
      price_cents: 2900,
      interval: 'month',
      is_popular: true,
      benefits: {
        downloads: true,
        comments: true,
        workspace: true,
        support: 'email'
      },
      features: [
        'Unlimited downloads',
        'Full solutions library',
        'Complete prompts collection',
        'Tools & hustles access',
        'Personal workspace',
        'Comment and react',
        'Email support'
      ],
      limits: {
        downloads_per_month: -1,
        comments_per_day: 50,
        workspace_items: 1000
      }
    },
    {
      name: 'Pro Annual',
      slug: 'pro-annual',
      description: 'Full access with 2 months free',
      price_cents: 29000,
      interval: 'year',
      is_featured: true,
      benefits: {
        downloads: true,
        comments: true,
        workspace: true,
        support: 'priority',
        early_access: true
      },
      features: [
        'Everything in Pro Monthly',
        'Priority support',
        'Early access to new content',
        '2 months free'
      ],
      limits: {
        downloads_per_month: -1,
        comments_per_day: 100,
        workspace_items: 5000
      }
    }
  ];
};

module.exports = Plan;