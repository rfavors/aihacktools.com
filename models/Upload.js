const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const crypto = require('crypto');
const path = require('path');

const Upload = sequelize.define('Upload', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  owner_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    },
    onDelete: 'CASCADE'
  },
  filename: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      len: [1, 255]
    }
  },
  original_name: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      len: [1, 255]
    }
  },
  mime_type: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      isIn: [[
        // Images
        'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
        // Videos
        'video/mp4', 'video/webm', 'video/quicktime',
        // Documents
        'application/pdf', 'application/zip', 'application/x-zip-compressed',
        'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/json', 'text/plain', 'text/csv', 'text/markdown'
      ]]
    }
  },
  kind: {
    type: DataTypes.ENUM('image', 'video', 'document', 'archive', 'data'),
    allowNull: false
  },
  size_bytes: {
    type: DataTypes.BIGINT,
    allowNull: false,
    validate: {
      min: 0,
      max: 104857600 // 100MB max
    }
  },
  url: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      isUrl: true
    }
  },
  storage_path: {
    type: DataTypes.STRING,
    allowNull: false
  },
  checksum: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      len: [64, 64] // SHA-256 hash
    }
  },
  visibility: {
    type: DataTypes.ENUM('public', 'private', 'unlisted'),
    defaultValue: 'private',
    allowNull: false
  },
  download_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {},
    validate: {
      isValidMetadata(value) {
        if (value && typeof value === 'object') {
          // Validate image metadata
          if (value.image) {
            const { width, height, format } = value.image;
            if (width && (typeof width !== 'number' || width <= 0)) {
              throw new Error('Invalid image width');
            }
            if (height && (typeof height !== 'number' || height <= 0)) {
              throw new Error('Invalid image height');
            }
          }
          
          // Validate video metadata
          if (value.video) {
            const { duration, bitrate, fps } = value.video;
            if (duration && (typeof duration !== 'number' || duration <= 0)) {
              throw new Error('Invalid video duration');
            }
          }
        }
      }
    }
  },
  alt_text: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      len: [0, 500]
    }
  },
  caption: {
    type: DataTypes.TEXT,
    allowNull: true,
    validate: {
      len: [0, 1000]
    }
  },
  tags: {
    type: DataTypes.JSON,
    defaultValue: [],
    validate: {
      isValidTags(value) {
        if (value && Array.isArray(value)) {
          if (value.length > 10) {
            throw new Error('Maximum 10 tags allowed');
          }
          value.forEach(tag => {
            if (typeof tag !== 'string' || tag.length > 50) {
              throw new Error('Each tag must be a string with max 50 characters');
            }
          });
        }
      }
    }
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  virus_scan_status: {
    type: DataTypes.ENUM('pending', 'clean', 'infected', 'error'),
    defaultValue: 'pending'
  },
  virus_scan_result: {
    type: DataTypes.JSON,
    allowNull: true
  },
  processing_status: {
    type: DataTypes.ENUM('pending', 'processing', 'completed', 'failed'),
    defaultValue: 'pending'
  },
  processing_result: {
    type: DataTypes.JSON,
    allowNull: true
  },
  thumbnail_url: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      isUrl: true
    }
  },
  compressed_url: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: {
      isUrl: true
    }
  }
}, {
  tableName: 'uploads',
  indexes: [
    {
      fields: ['owner_id']
    },
    {
      fields: ['kind']
    },
    {
      fields: ['visibility']
    },
    {
      fields: ['checksum']
    },
    {
      fields: ['created_at']
    },
    {
      fields: ['expires_at']
    },
    {
      fields: ['virus_scan_status']
    },
    {
      fields: ['processing_status']
    }
  ],
  hooks: {
    beforeCreate: (upload) => {
      // Determine kind from mime_type if not set
      if (!upload.kind) {
        upload.kind = Upload.getKindFromMimeType(upload.mime_type);
      }
      
      // Generate filename if not provided
      if (!upload.filename) {
        const ext = path.extname(upload.original_name);
        upload.filename = `${upload.id}${ext}`;
      }
    }
  }
});

// Instance methods
Upload.prototype.incrementDownload = function() {
  this.download_count += 1;
  return this.save({ fields: ['download_count'] });
};

Upload.prototype.isExpired = function() {
  return this.expires_at && new Date() > new Date(this.expires_at);
};

Upload.prototype.canUserAccess = function(user) {
  if (this.isExpired()) return false;
  if (this.visibility === 'public') return true;
  if (!user) return false;
  if (user.id === this.owner_id) return true;
  if (user.hasPermission('admin')) return true;
  return false;
};

Upload.prototype.canUserEdit = function(user) {
  if (!user) return false;
  if (user.id === this.owner_id) return true;
  if (user.hasPermission('admin')) return true;
  return false;
};

Upload.prototype.canUserDelete = function(user) {
  if (!user) return false;
  if (user.id === this.owner_id) return true;
  if (user.hasPermission('admin')) return true;
  return false;
};

Upload.prototype.getDisplaySize = function() {
  const bytes = this.size_bytes;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  if (bytes === 0) return '0 Bytes';
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
};

Upload.prototype.getFileExtension = function() {
  return path.extname(this.original_name).toLowerCase();
};

Upload.prototype.isImage = function() {
  return this.kind === 'image';
};

Upload.prototype.isVideo = function() {
  return this.kind === 'video';
};

Upload.prototype.isDocument = function() {
  return this.kind === 'document';
};

Upload.prototype.generateThumbnail = async function() {
  if (!this.isImage() && !this.isVideo()) {
    return null;
  }
  
  // This would integrate with image processing service
  // For now, return a placeholder
  const thumbnailPath = this.storage_path.replace(/\.[^/.]+$/, '_thumb.jpg');
  
  // Update thumbnail_url
  this.thumbnail_url = this.url.replace(/\.[^/.]+$/, '_thumb.jpg');
  await this.save();
  
  return this.thumbnail_url;
};

Upload.prototype.compress = async function() {
  if (!this.isImage() && !this.isVideo()) {
    return null;
  }
  
  // This would integrate with compression service
  const compressedPath = this.storage_path.replace(/\.[^/.]+$/, '_compressed' + this.getFileExtension());
  
  // Update compressed_url
  this.compressed_url = this.url.replace(/\.[^/.]+$/, '_compressed' + this.getFileExtension());
  await this.save();
  
  return this.compressed_url;
};

Upload.prototype.getShareableData = function() {
  return {
    id: this.id,
    filename: this.original_name,
    url: this.url,
    thumbnail: this.thumbnail_url,
    size: this.getDisplaySize(),
    type: this.kind,
    mime_type: this.mime_type
  };
};

Upload.prototype.toSafeJSON = function() {
  const values = Object.assign({}, this.get());
  delete values.storage_path;
  delete values.checksum;
  delete values.virus_scan_result;
  delete values.processing_result;
  return values;
};

// Class methods
Upload.getKindFromMimeType = function(mimeType) {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.includes('zip') || mimeType.includes('archive')) return 'archive';
  if (mimeType.includes('json') || mimeType.includes('csv') || mimeType.includes('excel')) return 'data';
  return 'document';
};

Upload.generateChecksum = function(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
};

Upload.findByOwner = function(ownerId, options = {}) {
  return this.findAll({
    where: {
      owner_id: ownerId,
      expires_at: {
        [sequelize.Op.or]: [
          null,
          { [sequelize.Op.gt]: new Date() }
        ]
      }
    },
    order: [['created_at', 'DESC']],
    ...options
  });
};

Upload.findByKind = function(kind, options = {}) {
  return this.findAll({
    where: {
      kind,
      visibility: 'public',
      expires_at: {
        [sequelize.Op.or]: [
          null,
          { [sequelize.Op.gt]: new Date() }
        ]
      }
    },
    order: [['created_at', 'DESC']],
    ...options
  });
};

Upload.findExpired = function() {
  return this.findAll({
    where: {
      expires_at: {
        [sequelize.Op.lt]: new Date()
      }
    }
  });
};

Upload.findPendingProcessing = function() {
  return this.findAll({
    where: {
      processing_status: 'pending'
    },
    order: [['created_at', 'ASC']]
  });
};

Upload.findPendingVirusScan = function() {
  return this.findAll({
    where: {
      virus_scan_status: 'pending'
    },
    order: [['created_at', 'ASC']]
  });
};

Upload.getStorageStats = function() {
  return this.findAll({
    attributes: [
      'kind',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      [sequelize.fn('SUM', sequelize.col('size_bytes')), 'total_size'],
      [sequelize.fn('AVG', sequelize.col('size_bytes')), 'avg_size']
    ],
    group: ['kind']
  });
};

Upload.getUserStorageUsage = function(userId) {
  return this.findAll({
    where: { owner_id: userId },
    attributes: [
      [sequelize.fn('COUNT', sequelize.col('id')), 'file_count'],
      [sequelize.fn('SUM', sequelize.col('size_bytes')), 'total_bytes']
    ],
    raw: true
  });
};

Upload.cleanupExpired = async function() {
  const expiredUploads = await this.findExpired();
  const fs = require('fs').promises;
  
  for (const upload of expiredUploads) {
    try {
      // Delete file from storage
      await fs.unlink(upload.storage_path);
      
      // Delete thumbnails and compressed versions
      if (upload.thumbnail_url) {
        const thumbnailPath = upload.storage_path.replace(/\.[^/.]+$/, '_thumb.jpg');
        await fs.unlink(thumbnailPath).catch(() => {});
      }
      
      if (upload.compressed_url) {
        const compressedPath = upload.storage_path.replace(/\.[^/.]+$/, '_compressed' + upload.getFileExtension());
        await fs.unlink(compressedPath).catch(() => {});
      }
      
      // Delete database record
      await upload.destroy();
    } catch (error) {
      console.error(`Failed to cleanup upload ${upload.id}:`, error);
    }
  }
  
  return expiredUploads.length;
};

module.exports = Upload;