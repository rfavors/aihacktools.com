const { DataTypes } = require('sequelize');
const bcrypt = require('bcryptjs');
const sequelize = require('../config/database');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: {
      isEmail: true
    }
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      len: [2, 100]
    }
  },
  password: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      len: [6, 255]
    }
  },
  avatar_url: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      isUrl: true
    }
  },
  role: {
    type: DataTypes.ENUM('guest', 'user_paid', 'skool_member', 'moderator', 'admin'),
    defaultValue: 'guest',
    allowNull: false
  },
  skool_member: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  email_verified: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  email_verification_token: {
    type: DataTypes.STRING,
    allowNull: true
  },
  password_reset_token: {
    type: DataTypes.STRING,
    allowNull: true
  },
  password_reset_expires: {
    type: DataTypes.DATE,
    allowNull: true
  },
  last_login: {
    type: DataTypes.DATE,
    allowNull: true
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  stripe_customer_id: {
    type: DataTypes.STRING,
    allowNull: true
  },
  preferences: {
    type: DataTypes.JSON,
    defaultValue: {
      theme: 'light',
      notifications: {
        email: true,
        browser: true,
        weekly_digest: true
      },
      privacy: {
        show_profile: true,
        show_activity: false
      }
    }
  }
}, {
  tableName: 'users',
  hooks: {
    beforeCreate: async (user) => {
      if (user.password) {
        const salt = await bcrypt.genSalt(12);
        user.password = await bcrypt.hash(user.password, salt);
      }
    },
    beforeUpdate: async (user) => {
      if (user.changed('password')) {
        const salt = await bcrypt.genSalt(12);
        user.password = await bcrypt.hash(user.password, salt);
      }
    }
  }
});

// Instance methods
User.prototype.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

User.prototype.toJSON = function() {
  const values = Object.assign({}, this.get());
  delete values.password;
  delete values.email_verification_token;
  delete values.password_reset_token;
  delete values.password_reset_expires;
  return values;
};

User.prototype.hasPermission = function(requiredRole) {
  const roleHierarchy = {
    'guest': 0,
    'user_paid': 1,
    'skool_member': 1,
    'moderator': 2,
    'admin': 3
  };
  
  return roleHierarchy[this.role] >= roleHierarchy[requiredRole];
};

User.prototype.canAccess = function(resource) {
  const permissions = {
    'downloads': ['user_paid', 'skool_member', 'moderator', 'admin'],
    'comments': ['user_paid', 'skool_member', 'moderator', 'admin'],
    'posting': ['user_paid', 'skool_member', 'moderator', 'admin'],
    'moderation': ['moderator', 'admin'],
    'admin_panel': ['admin']
  };
  
  return permissions[resource] ? permissions[resource].includes(this.role) : false;
};

module.exports = User;