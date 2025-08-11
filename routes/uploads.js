const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const crypto = require('crypto');
const { Upload, User } = require('../models');
const { auth, validation, errors, rateLimit } = require('../middleware');
const { asyncHandler } = errors;
const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = path.join(process.cwd(), 'uploads', req.user.id.toString());
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    const name = path.basename(file.originalname, ext);
    cb(null, `${name}-${uniqueSuffix}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  // Define allowed file types
  const allowedTypes = {
    image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'],
    video: ['video/mp4', 'video/webm', 'video/ogg'],
    document: ['application/pdf', 'text/plain', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    archive: ['application/zip', 'application/x-rar-compressed', 'application/x-7z-compressed'],
    data: ['application/json', 'text/csv', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
  };
  
  const allAllowedTypes = Object.values(allowedTypes).flat();
  
  if (allAllowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new errors.ValidationError(`File type ${file.mimetype} is not allowed`), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
    files: 10 // Max 10 files per request
  }
});

// Upload single file
router.post('/single',
  auth.authenticateToken,
  auth.requirePaidAccess,
  rateLimit.upload,
  upload.single('file'),
  validation.validateFileUpload,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new errors.ValidationError('No file uploaded');
    }
    
    const { visibility = 'private', alt_text, caption, tags } = req.body;
    
    // Calculate file checksum
    const fileBuffer = await fs.readFile(req.file.path);
    const checksum = crypto.createHash('sha256').update(fileBuffer).digest('hex');
    
    // Create upload record
    const uploadRecord = await Upload.create({
      owner_id: req.user.id,
      filename: req.file.originalname,
      mime_type: req.file.mimetype,
      size_bytes: req.file.size,
      storage_path: req.file.path,
      checksum,
      visibility,
      alt_text,
      caption,
      tags: tags ? tags.split(',').map(tag => tag.trim()) : [],
      metadata: {
        upload_ip: req.ip,
        user_agent: req.get('User-Agent')
      }
    });
    
    // Generate public URL
    const publicUrl = `/api/uploads/${uploadRecord.id}/download`;
    await uploadRecord.update({ url: publicUrl });
    
    res.status(201).json({
      success: true,
      message: 'File uploaded successfully',
      data: uploadRecord.toSafeJSON()
    });
  })
);

// Upload multiple files
router.post('/multiple',
  auth.authenticateToken,
  auth.requirePaidAccess,
  rateLimit.upload,
  upload.array('files', 10),
  validation.validateFileUpload,
  asyncHandler(async (req, res) => {
    if (!req.files || req.files.length === 0) {
      throw new errors.ValidationError('No files uploaded');
    }
    
    const { visibility = 'private', tags } = req.body;
    const uploadedFiles = [];
    
    for (const file of req.files) {
      // Calculate file checksum
      const fileBuffer = await fs.readFile(file.path);
      const checksum = crypto.createHash('sha256').update(fileBuffer).digest('hex');
      
      // Create upload record
      const uploadRecord = await Upload.create({
        owner_id: req.user.id,
        filename: file.originalname,
        mime_type: file.mimetype,
        size_bytes: file.size,
        storage_path: file.path,
        checksum,
        visibility,
        tags: tags ? tags.split(',').map(tag => tag.trim()) : [],
        metadata: {
          upload_ip: req.ip,
          user_agent: req.get('User-Agent')
        }
      });
      
      // Generate public URL
      const publicUrl = `/api/uploads/${uploadRecord.id}/download`;
      await uploadRecord.update({ url: publicUrl });
      
      uploadedFiles.push(uploadRecord.toSafeJSON());
    }
    
    res.status(201).json({
      success: true,
      message: `${uploadedFiles.length} files uploaded successfully`,
      data: uploadedFiles
    });
  })
);

// Get user's uploads
router.get('/my',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    const {
      kind,
      visibility,
      page = 1,
      limit = 20,
      sort = 'created_at',
      order = 'DESC'
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = { owner_id: req.user.id };
    
    if (kind) where.kind = kind;
    if (visibility) where.visibility = visibility;
    
    const { count, rows: uploads } = await Upload.findAndCountAll({
      where,
      order: [[sort, order.toUpperCase()]],
      limit: parseInt(limit),
      offset
    });
    
    res.json({
      success: true,
      data: {
        uploads: uploads.map(upload => upload.toSafeJSON()),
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

// Get upload by ID
router.get('/:id',
  auth.optionalAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const upload = await Upload.findByPk(id, {
      include: [{
        model: User,
        as: 'Owner',
        attributes: ['id', 'name', 'avatar_url']
      }]
    });
    
    if (!upload) {
      throw new errors.NotFoundError('Upload not found');
    }
    
    // Check access permissions
    if (!upload.canUserAccess(req.user)) {
      throw new errors.ForbiddenError('Access denied');
    }
    
    res.json({
      success: true,
      data: {
        ...upload.toSafeJSON(),
        owner: upload.Owner,
        can_edit: upload.canUserEdit(req.user),
        can_delete: upload.canUserDelete(req.user)
      }
    });
  })
);

// Download file
router.get('/:id/download',
  rateLimit.download,
  auth.optionalAuth,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const upload = await Upload.findByPk(id);
    
    if (!upload) {
      throw new errors.NotFoundError('File not found');
    }
    
    // Check access permissions
    if (!upload.canUserAccess(req.user)) {
      throw new errors.ForbiddenError('Access denied');
    }
    
    // Check if file exists
    try {
      await fs.access(upload.storage_path);
    } catch (error) {
      throw new errors.NotFoundError('File not found on disk');
    }
    
    // Increment download count
    await upload.incrementDownloadCount();
    
    // Set appropriate headers
    res.setHeader('Content-Type', upload.mime_type);
    res.setHeader('Content-Length', upload.size_bytes);
    res.setHeader('Content-Disposition', `attachment; filename="${upload.filename}"`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    
    // Stream file
    const fileStream = require('fs').createReadStream(upload.storage_path);
    fileStream.pipe(res);
  })
);

// Update upload metadata
router.patch('/:id',
  auth.authenticateToken,
  validation.validateBody('uploadMetadata'),
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const upload = await Upload.findByPk(id);
    
    if (!upload) {
      throw new errors.NotFoundError('Upload not found');
    }
    
    // Check edit permissions
    if (!upload.canUserEdit(req.user)) {
      throw new errors.ForbiddenError('You can only edit your own uploads');
    }
    
    const allowedFields = ['visibility', 'alt_text', 'caption', 'tags'];
    const updateData = {};
    
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    });
    
    if (updateData.tags && typeof updateData.tags === 'string') {
      updateData.tags = updateData.tags.split(',').map(tag => tag.trim());
    }
    
    await upload.update(updateData);
    
    res.json({
      success: true,
      message: 'Upload updated successfully',
      data: upload.toSafeJSON()
    });
  })
);

// Delete upload
router.delete('/:id',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    
    const upload = await Upload.findByPk(id);
    
    if (!upload) {
      throw new errors.NotFoundError('Upload not found');
    }
    
    // Check delete permissions
    if (!upload.canUserDelete(req.user)) {
      throw new errors.ForbiddenError('You can only delete your own uploads');
    }
    
    // Delete file from disk
    try {
      await fs.unlink(upload.storage_path);
    } catch (error) {
      // File might already be deleted, continue with database cleanup
      console.warn(`Failed to delete file ${upload.storage_path}:`, error.message);
    }
    
    // Delete database record
    await upload.destroy();
    
    res.json({
      success: true,
      message: 'Upload deleted successfully'
    });
  })
);

// Generate thumbnail (for images)
router.post('/:id/thumbnail',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { width = 300, height = 300, quality = 80 } = req.body;
    
    const upload = await Upload.findByPk(id);
    
    if (!upload) {
      throw new errors.NotFoundError('Upload not found');
    }
    
    // Check edit permissions
    if (!upload.canUserEdit(req.user)) {
      throw new errors.ForbiddenError('Access denied');
    }
    
    if (upload.kind !== 'image') {
      throw new errors.ValidationError('Thumbnails can only be generated for images');
    }
    
    try {
      const thumbnailUrl = await upload.generateThumbnail({
        width: parseInt(width),
        height: parseInt(height),
        quality: parseInt(quality)
      });
      
      res.json({
        success: true,
        message: 'Thumbnail generated successfully',
        data: {
          thumbnail_url: thumbnailUrl
        }
      });
    } catch (error) {
      throw new errors.ServiceUnavailableError('Failed to generate thumbnail: ' + error.message);
    }
  })
);

// Compress file
router.post('/:id/compress',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { quality = 80, format } = req.body;
    
    const upload = await Upload.findByPk(id);
    
    if (!upload) {
      throw new errors.NotFoundError('Upload not found');
    }
    
    // Check edit permissions
    if (!upload.canUserEdit(req.user)) {
      throw new errors.ForbiddenError('Access denied');
    }
    
    try {
      const compressedUrl = await upload.compressFile({
        quality: parseInt(quality),
        format
      });
      
      res.json({
        success: true,
        message: 'File compressed successfully',
        data: {
          compressed_url: compressedUrl
        }
      });
    } catch (error) {
      throw new errors.ServiceUnavailableError('Failed to compress file: ' + error.message);
    }
  })
);

// Get upload statistics
router.get('/stats/overview',
  auth.authenticateToken,
  asyncHandler(async (req, res) => {
    const stats = await Upload.getStorageStats(req.user.id);
    
    res.json({
      success: true,
      data: stats
    });
  })
);

// Get public uploads (for browsing)
router.get('/public/browse',
  rateLimit.general,
  asyncHandler(async (req, res) => {
    const {
      kind,
      tags,
      page = 1,
      limit = 20,
      sort = 'created_at',
      order = 'DESC'
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = { visibility: 'public' };
    
    if (kind) where.kind = kind;
    if (tags) {
      const tagArray = tags.split(',').map(tag => tag.trim());
      where.tags = {
        [require('sequelize').Op.overlap]: tagArray
      };
    }
    
    const { count, rows: uploads } = await Upload.findAndCountAll({
      where,
      include: [{
        model: User,
        as: 'Owner',
        attributes: ['id', 'name', 'avatar_url']
      }],
      order: [[sort, order.toUpperCase()]],
      limit: parseInt(limit),
      offset
    });
    
    res.json({
      success: true,
      data: {
        uploads: uploads.map(upload => ({
          ...upload.toSafeJSON(),
          owner: upload.Owner
        })),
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

// Cleanup expired uploads (admin only)
router.post('/cleanup/expired',
  auth.authenticateToken,
  auth.requireRole(['admin']),
  asyncHandler(async (req, res) => {
    const cleanedCount = await Upload.cleanupExpiredUploads();
    
    res.json({
      success: true,
      message: `Cleaned up ${cleanedCount} expired uploads`
    });
  })
);

// Get upload analytics (admin only)
router.get('/analytics/overview',
  auth.authenticateToken,
  auth.requireRole(['admin']),
  asyncHandler(async (req, res) => {
    const { timeframe = 'month' } = req.query;
    
    const analytics = await Upload.getAnalytics({ timeframe });
    
    res.json({
      success: true,
      data: analytics
    });
  })
);

module.exports = router;