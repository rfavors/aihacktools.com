const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Subscription = sequelize.define('Subscription', {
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
  plan_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'plans',
      key: 'id'
    }
  },
  stripe_customer_id: {
    type: DataTypes.STRING,
    allowNull: true
  },
  stripe_subscription_id: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true
  },
  stripe_price_id: {
    type: DataTypes.STRING,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM(
      'incomplete',
      'incomplete_expired',
      'trialing',
      'active',
      'past_due',
      'canceled',
      'unpaid',
      'paused'
    ),
    allowNull: false,
    defaultValue: 'incomplete'
  },
  current_period_start: {
    type: DataTypes.DATE,
    allowNull: true
  },
  current_period_end: {
    type: DataTypes.DATE,
    allowNull: true
  },
  trial_start: {
    type: DataTypes.DATE,
    allowNull: true
  },
  trial_end: {
    type: DataTypes.DATE,
    allowNull: true
  },
  cancel_at_period_end: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  canceled_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  ended_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  quantity: {
    type: DataTypes.INTEGER,
    defaultValue: 1,
    validate: {
      min: 1
    }
  },
  discount_coupon: {
    type: DataTypes.STRING,
    allowNull: true
  },
  discount_amount: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  discount_percentage: {
    type: DataTypes.FLOAT,
    allowNull: true,
    validate: {
      min: 0,
      max: 100
    }
  },
  tax_percentage: {
    type: DataTypes.FLOAT,
    defaultValue: 0,
    validate: {
      min: 0,
      max: 100
    }
  },
  billing_cycle_anchor: {
    type: DataTypes.DATE,
    allowNull: true
  },
  collection_method: {
    type: DataTypes.ENUM('charge_automatically', 'send_invoice'),
    defaultValue: 'charge_automatically'
  },
  days_until_due: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: {
      min: 1,
      max: 30
    }
  },
  default_payment_method: {
    type: DataTypes.STRING,
    allowNull: true
  },
  latest_invoice: {
    type: DataTypes.STRING,
    allowNull: true
  },
  pending_setup_intent: {
    type: DataTypes.STRING,
    allowNull: true
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {}
  },
  usage_tracking: {
    type: DataTypes.JSON,
    defaultValue: {
      downloads_this_period: 0,
      comments_this_period: 0,
      api_calls_this_period: 0,
      last_reset: null
    }
  },
  billing_address: {
    type: DataTypes.JSON,
    allowNull: true
  },
  payment_settings: {
    type: DataTypes.JSON,
    defaultValue: {
      payment_method_types: ['card'],
      save_default_payment_method: 'on_subscription'
    }
  },
  pause_collection: {
    type: DataTypes.JSON,
    allowNull: true
  },
  pending_update: {
    type: DataTypes.JSON,
    allowNull: true
  }
}, {
  tableName: 'subscriptions',
  indexes: [
    {
      fields: ['user_id']
    },
    {
      fields: ['status']
    },
    {
      fields: ['current_period_end']
    },
    {
      unique: true,
      fields: ['stripe_subscription_id']
    },
    {
      fields: ['stripe_customer_id']
    }
  ]
});

// Instance methods
Subscription.prototype.isActive = function() {
  return ['active', 'trialing'].includes(this.status);
};

Subscription.prototype.isExpired = function() {
  if (!this.current_period_end) return false;
  return new Date() > new Date(this.current_period_end);
};

Subscription.prototype.isInTrial = function() {
  if (this.status !== 'trialing') return false;
  if (!this.trial_end) return false;
  return new Date() < new Date(this.trial_end);
};

Subscription.prototype.daysUntilExpiry = function() {
  if (!this.current_period_end) return null;
  const now = new Date();
  const expiry = new Date(this.current_period_end);
  const diffTime = expiry - now;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

Subscription.prototype.daysUntilTrialEnd = function() {
  if (!this.trial_end) return null;
  const now = new Date();
  const trialEnd = new Date(this.trial_end);
  const diffTime = trialEnd - now;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

Subscription.prototype.canUseFeature = function(feature, limit = null) {
  if (!this.isActive()) return false;
  
  if (limit && this.usage_tracking) {
    const currentUsage = this.usage_tracking[`${feature}_this_period`] || 0;
    return limit === -1 || currentUsage < limit;
  }
  
  return true;
};

Subscription.prototype.incrementUsage = function(feature, amount = 1) {
  if (!this.usage_tracking) {
    this.usage_tracking = {
      downloads_this_period: 0,
      comments_this_period: 0,
      api_calls_this_period: 0,
      last_reset: null
    };
  }
  
  const key = `${feature}_this_period`;
  this.usage_tracking[key] = (this.usage_tracking[key] || 0) + amount;
  this.changed('usage_tracking', true);
};

Subscription.prototype.resetUsage = function() {
  this.usage_tracking = {
    downloads_this_period: 0,
    comments_this_period: 0,
    api_calls_this_period: 0,
    last_reset: new Date()
  };
  this.changed('usage_tracking', true);
};

Subscription.prototype.shouldResetUsage = function() {
  if (!this.usage_tracking?.last_reset || !this.current_period_start) {
    return true;
  }
  
  const lastReset = new Date(this.usage_tracking.last_reset);
  const periodStart = new Date(this.current_period_start);
  
  return lastReset < periodStart;
};

Subscription.prototype.getUsagePercentage = function(feature, limit) {
  if (limit === -1) return 0; // Unlimited
  if (!this.usage_tracking) return 0;
  
  const usage = this.usage_tracking[`${feature}_this_period`] || 0;
  return Math.min((usage / limit) * 100, 100);
};

Subscription.prototype.willRenew = function() {
  return this.isActive() && !this.cancel_at_period_end;
};

Subscription.prototype.getNextBillingDate = function() {
  if (!this.willRenew()) return null;
  return this.current_period_end;
};

Subscription.prototype.getProrationAmount = function(newPriceAmount, oldPriceAmount) {
  if (!this.current_period_start || !this.current_period_end) return 0;
  
  const now = new Date();
  const periodStart = new Date(this.current_period_start);
  const periodEnd = new Date(this.current_period_end);
  
  const totalPeriodDays = (periodEnd - periodStart) / (1000 * 60 * 60 * 24);
  const remainingDays = (periodEnd - now) / (1000 * 60 * 60 * 24);
  
  const remainingPercentage = remainingDays / totalPeriodDays;
  
  const oldRemaining = oldPriceAmount * remainingPercentage;
  const newRemaining = newPriceAmount * remainingPercentage;
  
  return Math.round(newRemaining - oldRemaining);
};

// Class methods
Subscription.findActiveByUserId = function(userId) {
  return this.findOne({
    where: {
      user_id: userId,
      status: ['active', 'trialing']
    },
    include: ['Plan']
  });
};

Subscription.findExpiringSubscriptions = function(days = 7) {
  const expiryDate = new Date();
  expiryDate.setDate(expiryDate.getDate() + days);
  
  return this.findAll({
    where: {
      status: 'active',
      cancel_at_period_end: true,
      current_period_end: {
        [sequelize.Op.lte]: expiryDate
      }
    },
    include: ['User', 'Plan']
  });
};

module.exports = Subscription;