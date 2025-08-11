const express = require('express');
const { Op } = require('sequelize');
const { SearchIndex, Content, CommunityPost, User } = require('../models');
const { auth, validation, errors, rateLimit } = require('../middleware');
const { asyncHandler } = errors;
const router = express.Router();

// Global search endpoint
router.get('/',
  rateLimit.search,
  auth.optionalAuth,
  validation.validateQuery('search'),
  asyncHandler(async (req, res) => {
    const {
      q: query,
      type,
      category,
      tags,
      author,
      sort = 'relevance',
      page = 1,
      limit = 20,
      include_drafts = false
    } = req.query;
    
    if (!query || query.trim().length < 2) {
      throw new errors.ValidationError('Search query must be at least 2 characters long');
    }
    
    const offset = (page - 1) * limit;
    const where = {};
    
    // Content type filtering
    if (type) {
      where.content_type = type;
    }
    
    // Category filtering
    if (category) {
      where.category = category;
    }
    
    // Tags filtering
    if (tags) {
      const tagArray = tags.split(',').map(tag => tag.trim());
      where.tags = {
        [Op.overlap]: tagArray
      };
    }
    
    // Author filtering
    if (author) {
      where.author_id = author;
    }
    
    // Status filtering
    if (req.user?.role === 'admin' || req.user?.role === 'moderator') {
      if (!include_drafts) {
        where.status = 'published';
      }
    } else {
      where.status = 'published';
    }
    
    let orderClause;
    switch (sort) {
      case 'date':
        orderClause = [['published_at', 'DESC']];
        break;
      case 'popularity':
        orderClause = [['view_count', 'DESC'], ['like_count', 'DESC']];
        break;
      case 'quality':
        orderClause = [['quality_score', 'DESC']];
        break;
      default: // relevance
        orderClause = [['boost_score', 'DESC'], ['quality_score', 'DESC']];
    }
    
    // Perform keyword search
    const keywordResults = await SearchIndex.keywordSearch(query, {
      where,
      limit: parseInt(limit),
      offset,
      order: orderClause
    });
    
    // Get total count for pagination
    const totalCount = await SearchIndex.count({
      where: {
        ...where,
        [Op.or]: [
          { title: { [Op.iLike]: `%${query}%` } },
          { body: { [Op.iLike]: `%${query}%` } },
          { excerpt: { [Op.iLike]: `%${query}%` } }
        ]
      }
    });
    
    // Enhance results with actual content data
    const enhancedResults = await Promise.all(
      keywordResults.map(async (result) => {
        let contentData = null;
        
        if (result.content_type === 'content') {
          contentData = await Content.findByPk(result.content_id, {
            include: [{
              model: User,
              as: 'Author',
              attributes: ['id', 'name', 'avatar_url']
            }]
          });
        } else if (result.content_type === 'community_post') {
          contentData = await CommunityPost.findByPk(result.content_id, {
            include: [{
              model: User,
              as: 'User',
              attributes: ['id', 'name', 'avatar_url']
            }]
          });
        }
        
        return {
          ...result.toJSON(),
          content: contentData
        };
      })
    );
    
    res.json({
      success: true,
      data: {
        results: enhancedResults,
        query,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: totalCount,
          pages: Math.ceil(totalCount / limit)
        },
        filters: {
          type,
          category,
          tags,
          author,
          sort
        }
      }
    });
  })
);

// Semantic search endpoint (requires paid access)
router.get('/semantic',
  rateLimit.search,
  auth.authenticateToken,
  auth.requirePaidAccess,
  validation.validateQuery('search'),
  asyncHandler(async (req, res) => {
    const {
      q: query,
      type,
      category,
      limit = 10,
      threshold = 0.7
    } = req.query;
    
    if (!query || query.trim().length < 3) {
      throw new errors.ValidationError('Semantic search query must be at least 3 characters long');
    }
    
    const where = { status: 'published' };
    
    if (type) where.content_type = type;
    if (category) where.category = category;
    
    // Perform semantic search
    const results = await SearchIndex.semanticSearch(query, {
      where,
      limit: parseInt(limit),
      threshold: parseFloat(threshold)
    });
    
    // Enhance results with actual content data
    const enhancedResults = await Promise.all(
      results.map(async (result) => {
        let contentData = null;
        
        if (result.content_type === 'content') {
          contentData = await Content.findByPk(result.content_id, {
            include: [{
              model: User,
              as: 'Author',
              attributes: ['id', 'name', 'avatar_url']
            }]
          });
        } else if (result.content_type === 'community_post') {
          contentData = await CommunityPost.findByPk(result.content_id, {
            include: [{
              model: User,
              as: 'User',
              attributes: ['id', 'name', 'avatar_url']
            }]
          });
        }
        
        return {
          ...result.toJSON(),
          content: contentData
        };
      })
    );
    
    res.json({
      success: true,
      data: {
        results: enhancedResults,
        query,
        search_type: 'semantic',
        threshold
      }
    });
  })
);

// Hybrid search endpoint (combines keyword and semantic)
router.get('/hybrid',
  rateLimit.search,
  auth.authenticateToken,
  auth.requirePaidAccess,
  validation.validateQuery('search'),
  asyncHandler(async (req, res) => {
    const {
      q: query,
      type,
      category,
      limit = 20,
      semantic_weight = 0.6,
      keyword_weight = 0.4
    } = req.query;
    
    if (!query || query.trim().length < 3) {
      throw new errors.ValidationError('Hybrid search query must be at least 3 characters long');
    }
    
    const where = { status: 'published' };
    
    if (type) where.content_type = type;
    if (category) where.category = category;
    
    // Perform hybrid search
    const results = await SearchIndex.hybridSearch(query, {
      where,
      limit: parseInt(limit),
      semanticWeight: parseFloat(semantic_weight),
      keywordWeight: parseFloat(keyword_weight)
    });
    
    // Enhance results with actual content data
    const enhancedResults = await Promise.all(
      results.map(async (result) => {
        let contentData = null;
        
        if (result.content_type === 'content') {
          contentData = await Content.findByPk(result.content_id, {
            include: [{
              model: User,
              as: 'Author',
              attributes: ['id', 'name', 'avatar_url']
            }]
          });
        } else if (result.content_type === 'community_post') {
          contentData = await CommunityPost.findByPk(result.content_id, {
            include: [{
              model: User,
              as: 'User',
              attributes: ['id', 'name', 'avatar_url']
            }]
          });
        }
        
        return {
          ...result.toJSON(),
          content: contentData
        };
      })
    );
    
    res.json({
      success: true,
      data: {
        results: enhancedResults,
        query,
        search_type: 'hybrid',
        weights: {
          semantic: parseFloat(semantic_weight),
          keyword: parseFloat(keyword_weight)
        }
      }
    });
  })
);

// Autocomplete suggestions
router.get('/suggestions',
  rateLimit.search,
  asyncHandler(async (req, res) => {
    const { q: query, limit = 10 } = req.query;
    
    if (!query || query.trim().length < 2) {
      return res.json({
        success: true,
        data: {
          suggestions: []
        }
      });
    }
    
    const suggestions = await SearchIndex.getAutocompleteSuggestions(query, {
      limit: parseInt(limit)
    });
    
    res.json({
      success: true,
      data: {
        suggestions,
        query
      }
    });
  })
);

// Search by content type
router.get('/type/:type',
  rateLimit.search,
  auth.optionalAuth,
  asyncHandler(async (req, res) => {
    const { type } = req.params;
    const {
      q: query,
      category,
      tags,
      page = 1,
      limit = 20,
      sort = 'relevance'
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = {
      content_type: type,
      status: 'published'
    };
    
    if (category) where.category = category;
    if (tags) {
      const tagArray = tags.split(',').map(tag => tag.trim());
      where.tags = { [Op.overlap]: tagArray };
    }
    
    let orderClause;
    switch (sort) {
      case 'date':
        orderClause = [['published_at', 'DESC']];
        break;
      case 'popularity':
        orderClause = [['view_count', 'DESC']];
        break;
      default:
        orderClause = [['quality_score', 'DESC']];
    }
    
    let results;
    if (query) {
      results = await SearchIndex.keywordSearch(query, {
        where,
        limit: parseInt(limit),
        offset,
        order: orderClause
      });
    } else {
      const { count, rows } = await SearchIndex.findAndCountAll({
        where,
        order: orderClause,
        limit: parseInt(limit),
        offset
      });
      results = rows;
    }
    
    res.json({
      success: true,
      data: {
        results,
        type,
        query: query || null,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: results.length,
          pages: Math.ceil(results.length / limit)
        }
      }
    });
  })
);

// Search by category
router.get('/category/:category',
  rateLimit.search,
  asyncHandler(async (req, res) => {
    const { category } = req.params;
    const {
      q: query,
      type,
      page = 1,
      limit = 20,
      sort = 'date'
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = {
      category,
      status: 'published'
    };
    
    if (type) where.content_type = type;
    
    let orderClause;
    switch (sort) {
      case 'popularity':
        orderClause = [['view_count', 'DESC']];
        break;
      case 'quality':
        orderClause = [['quality_score', 'DESC']];
        break;
      default:
        orderClause = [['published_at', 'DESC']];
    }
    
    let results;
    if (query) {
      results = await SearchIndex.keywordSearch(query, {
        where,
        limit: parseInt(limit),
        offset,
        order: orderClause
      });
    } else {
      const { count, rows } = await SearchIndex.findAndCountAll({
        where,
        order: orderClause,
        limit: parseInt(limit),
        offset
      });
      results = rows;
    }
    
    res.json({
      success: true,
      data: {
        results,
        category,
        query: query || null,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: results.length,
          pages: Math.ceil(results.length / limit)
        }
      }
    });
  })
);

// Search by tags
router.get('/tags/:tag',
  rateLimit.search,
  asyncHandler(async (req, res) => {
    const { tag } = req.params;
    const {
      type,
      category,
      page = 1,
      limit = 20,
      sort = 'date'
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = {
      tags: { [Op.contains]: [tag] },
      status: 'published'
    };
    
    if (type) where.content_type = type;
    if (category) where.category = category;
    
    let orderClause;
    switch (sort) {
      case 'popularity':
        orderClause = [['view_count', 'DESC']];
        break;
      case 'quality':
        orderClause = [['quality_score', 'DESC']];
        break;
      default:
        orderClause = [['published_at', 'DESC']];
    }
    
    const { count, rows: results } = await SearchIndex.findAndCountAll({
      where,
      order: orderClause,
      limit: parseInt(limit),
      offset
    });
    
    res.json({
      success: true,
      data: {
        results,
        tag,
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

// Search by author
router.get('/author/:authorId',
  rateLimit.search,
  asyncHandler(async (req, res) => {
    const { authorId } = req.params;
    const {
      type,
      category,
      page = 1,
      limit = 20,
      sort = 'date'
    } = req.query;
    
    const offset = (page - 1) * limit;
    const where = {
      author_id: authorId,
      status: 'published'
    };
    
    if (type) where.content_type = type;
    if (category) where.category = category;
    
    let orderClause;
    switch (sort) {
      case 'popularity':
        orderClause = [['view_count', 'DESC']];
        break;
      case 'quality':
        orderClause = [['quality_score', 'DESC']];
        break;
      default:
        orderClause = [['published_at', 'DESC']];
    }
    
    const { count, rows: results } = await SearchIndex.findAndCountAll({
      where,
      order: orderClause,
      limit: parseInt(limit),
      offset,
      include: [{
        model: User,
        as: 'Author',
        attributes: ['id', 'name', 'avatar_url']
      }]
    });
    
    res.json({
      success: true,
      data: {
        results,
        author_id: authorId,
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

// Get trending searches
router.get('/trending',
  rateLimit.general,
  asyncHandler(async (req, res) => {
    const { limit = 10, timeframe = 'week' } = req.query;
    
    // This would typically come from a search analytics system
    // For now, return popular content as trending
    const trending = await SearchIndex.getTrendingContent({
      timeframe,
      limit: parseInt(limit)
    });
    
    res.json({
      success: true,
      data: {
        trending,
        timeframe
      }
    });
  })
);

// Get search statistics (admin only)
router.get('/stats',
  auth.authenticateToken,
  auth.requireRole(['admin']),
  asyncHandler(async (req, res) => {
    const { timeframe = 'month' } = req.query;
    
    const stats = await SearchIndex.getSearchStats({ timeframe });
    
    res.json({
      success: true,
      data: stats
    });
  })
);

// Reindex content (admin only)
router.post('/reindex',
  auth.authenticateToken,
  auth.requireRole(['admin']),
  asyncHandler(async (req, res) => {
    const { content_type, content_id } = req.body;
    
    if (content_id) {
      // Reindex specific content
      await SearchIndex.reindexContent(content_type, content_id);
    } else {
      // Reindex all content of type
      await SearchIndex.reindexAllContent(content_type);
    }
    
    res.json({
      success: true,
      message: 'Reindexing completed successfully'
    });
  })
);

module.exports = router;