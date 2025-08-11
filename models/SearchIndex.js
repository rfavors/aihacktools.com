const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const SearchIndex = sequelize.define('SearchIndex', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  content_type: {
    type: DataTypes.ENUM('content', 'community_post', 'user', 'comment'),
    allowNull: false
  },
  content_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  title: {
    type: DataTypes.STRING,
    allowNull: true
  },
  body: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  excerpt: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  tags: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  category: {
    type: DataTypes.STRING,
    allowNull: true
  },
  author_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  author_name: {
    type: DataTypes.STRING,
    allowNull: true
  },
  status: {
    type: DataTypes.STRING,
    allowNull: false,
    defaultValue: 'published'
  },
  published_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  keywords: {
    type: 'TSVECTOR',
    allowNull: true
  },
  embedding: {
    type: DataTypes.JSON,
    allowNull: true,
    validate: {
      isValidEmbedding(value) {
        if (value && (!Array.isArray(value) || value.length === 0)) {
          throw new Error('Embedding must be a non-empty array of numbers');
        }
        
        if (value && value.some(v => typeof v !== 'number' || isNaN(v))) {
          throw new Error('Embedding must contain only valid numbers');
        }
      }
    }
  },
  embedding_model: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: 'text-embedding-ada-002'
  },
  boost_score: {
    type: DataTypes.FLOAT,
    defaultValue: 1.0,
    validate: {
      min: 0,
      max: 10
    }
  },
  view_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  like_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  comment_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  quality_score: {
    type: DataTypes.FLOAT,
    allowNull: true,
    validate: {
      min: 0,
      max: 1
    }
  },
  language: {
    type: DataTypes.STRING(5),
    defaultValue: 'en',
    validate: {
      isIn: [['en', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ja', 'ko', 'zh']]
    }
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {},
    validate: {
      isValidMetadata(value) {
        if (value && typeof value !== 'object') {
          throw new Error('Metadata must be an object');
        }
      }
    }
  },
  indexed_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'search_index',
  indexes: [
    {
      fields: ['content_type', 'content_id'],
      unique: true
    },
    {
      fields: ['content_type']
    },
    {
      fields: ['status']
    },
    {
      fields: ['author_id']
    },
    {
      fields: ['category']
    },
    {
      fields: ['published_at']
    },
    {
      fields: ['tags'],
      using: 'gin'
    },
    {
      fields: ['keywords'],
      using: 'gin'
    },
    {
      fields: ['boost_score']
    },
    {
      fields: ['quality_score']
    },
    {
      fields: ['language']
    },
    {
      fields: ['view_count']
    },
    {
      fields: ['like_count']
    },
    {
      fields: ['indexed_at']
    }
  ],
  hooks: {
    beforeSave: async (searchIndex) => {
      // Generate keywords using PostgreSQL's to_tsvector
      if (searchIndex.changed('title') || searchIndex.changed('body') || searchIndex.changed('excerpt')) {
        const searchText = [
          searchIndex.title,
          searchIndex.excerpt,
          searchIndex.body
        ].filter(Boolean).join(' ');
        
        if (searchText.trim()) {
          // This would be executed as a raw query to generate tsvector
          searchIndex.setDataValue('keywords', searchText);
        }
      }
      
      // Calculate quality score based on various factors
      if (searchIndex.changed('view_count') || searchIndex.changed('like_count') || searchIndex.changed('comment_count')) {
        searchIndex.quality_score = searchIndex.calculateQualityScore();
      }
      
      // Update indexed_at timestamp
      searchIndex.indexed_at = new Date();
    }
  }
});

// Instance methods
SearchIndex.prototype.calculateQualityScore = function() {
  const viewWeight = 0.3;
  const likeWeight = 0.4;
  const commentWeight = 0.3;
  
  // Normalize scores (assuming max values for scaling)
  const maxViews = 10000;
  const maxLikes = 1000;
  const maxComments = 500;
  
  const normalizedViews = Math.min(this.view_count / maxViews, 1);
  const normalizedLikes = Math.min(this.like_count / maxLikes, 1);
  const normalizedComments = Math.min(this.comment_count / maxComments, 1);
  
  return (
    normalizedViews * viewWeight +
    normalizedLikes * likeWeight +
    normalizedComments * commentWeight
  );
};

SearchIndex.prototype.updateStats = async function(stats) {
  if (stats.view_count !== undefined) {
    this.view_count = stats.view_count;
  }
  if (stats.like_count !== undefined) {
    this.like_count = stats.like_count;
  }
  if (stats.comment_count !== undefined) {
    this.comment_count = stats.comment_count;
  }
  
  this.quality_score = this.calculateQualityScore();
  await this.save();
  
  return this;
};

SearchIndex.prototype.updateEmbedding = async function(embedding, model = 'text-embedding-ada-002') {
  this.embedding = embedding;
  this.embedding_model = model;
  this.indexed_at = new Date();
  
  await this.save();
  return this;
};

SearchIndex.prototype.boost = async function(score) {
  this.boost_score = Math.max(0, Math.min(10, score));
  await this.save();
  return this;
};

SearchIndex.prototype.getSearchableText = function() {
  return [
    this.title,
    this.excerpt,
    this.body,
    ...(this.tags || [])
  ].filter(Boolean).join(' ');
};

// Class methods
SearchIndex.keywordSearch = function(query, options = {}) {
  const {
    contentTypes = ['content', 'community_post'],
    categories = [],
    tags = [],
    authorId = null,
    language = 'en',
    limit = 20,
    offset = 0,
    minQualityScore = 0
  } = options;
  
  const whereConditions = {
    status: 'published',
    content_type: contentTypes,
    language
  };
  
  if (categories.length > 0) {
    whereConditions.category = categories;
  }
  
  if (tags.length > 0) {
    whereConditions.tags = {
      [sequelize.Op.overlap]: tags
    };
  }
  
  if (authorId) {
    whereConditions.author_id = authorId;
  }
  
  if (minQualityScore > 0) {
    whereConditions.quality_score = {
      [sequelize.Op.gte]: minQualityScore
    };
  }
  
  // Use PostgreSQL full-text search
  const tsQuery = query.split(' ').map(term => `${term}:*`).join(' & ');
  
  return this.findAll({
    where: {
      ...whereConditions,
      [sequelize.Op.and]: [
        sequelize.literal(`keywords @@ to_tsquery('english', '${tsQuery}')`)
      ]
    },
    order: [
      [sequelize.literal(`ts_rank(keywords, to_tsquery('english', '${tsQuery}')) * boost_score`), 'DESC'],
      ['quality_score', 'DESC'],
      ['published_at', 'DESC']
    ],
    limit,
    offset
  });
};

SearchIndex.semanticSearch = function(queryEmbedding, options = {}) {
  const {
    contentTypes = ['content', 'community_post'],
    categories = [],
    tags = [],
    authorId = null,
    language = 'en',
    limit = 20,
    offset = 0,
    minSimilarity = 0.7,
    minQualityScore = 0
  } = options;
  
  const whereConditions = {
    status: 'published',
    content_type: contentTypes,
    language,
    embedding: {
      [sequelize.Op.ne]: null
    }
  };
  
  if (categories.length > 0) {
    whereConditions.category = categories;
  }
  
  if (tags.length > 0) {
    whereConditions.tags = {
      [sequelize.Op.overlap]: tags
    };
  }
  
  if (authorId) {
    whereConditions.author_id = authorId;
  }
  
  if (minQualityScore > 0) {
    whereConditions.quality_score = {
      [sequelize.Op.gte]: minQualityScore
    };
  }
  
  // Use cosine similarity for vector search
  const embeddingStr = `[${queryEmbedding.join(',')}]`;
  
  return this.findAll({
    where: whereConditions,
    attributes: {
      include: [
        [sequelize.literal(`1 - (embedding <=> '${embeddingStr}')`), 'similarity']
      ]
    },
    having: sequelize.literal(`1 - (embedding <=> '${embeddingStr}') >= ${minSimilarity}`),
    order: [
      [sequelize.literal(`(1 - (embedding <=> '${embeddingStr}')) * boost_score * (quality_score + 0.1)`), 'DESC'],
      ['published_at', 'DESC']
    ],
    limit,
    offset
  });
};

SearchIndex.hybridSearch = function(query, queryEmbedding, options = {}) {
  const {
    keywordWeight = 0.3,
    semanticWeight = 0.7,
    ...searchOptions
  } = options;
  
  // This would combine keyword and semantic search results
  // For now, we'll use semantic search as primary with keyword fallback
  return this.semanticSearch(queryEmbedding, {
    ...searchOptions,
    minSimilarity: 0.6
  });
};

SearchIndex.findByContentType = function(contentType, options = {}) {
  return this.findAll({
    where: {
      content_type: contentType,
      status: 'published'
    },
    order: [['quality_score', 'DESC'], ['published_at', 'DESC']],
    ...options
  });
};

SearchIndex.findByCategory = function(category, options = {}) {
  return this.findAll({
    where: {
      category,
      status: 'published'
    },
    order: [['quality_score', 'DESC'], ['published_at', 'DESC']],
    ...options
  });
};

SearchIndex.findByTags = function(tags, options = {}) {
  return this.findAll({
    where: {
      tags: {
        [sequelize.Op.overlap]: Array.isArray(tags) ? tags : [tags]
      },
      status: 'published'
    },
    order: [['quality_score', 'DESC'], ['published_at', 'DESC']],
    ...options
  });
};

SearchIndex.findByAuthor = function(authorId, options = {}) {
  return this.findAll({
    where: {
      author_id: authorId,
      status: 'published'
    },
    order: [['published_at', 'DESC']],
    ...options
  });
};

SearchIndex.findPopular = function(timeframe = '7 days', options = {}) {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      status: 'published',
      published_at: {
        [sequelize.Op.gte]: since
      }
    },
    order: [
      [sequelize.literal('(view_count * 0.1 + like_count * 0.5 + comment_count * 0.4) * boost_score'), 'DESC'],
      ['published_at', 'DESC']
    ],
    ...options
  });
};

SearchIndex.findTrending = function(options = {}) {
  const since = new Date();
  since.setDate(since.getDate() - 3); // Last 3 days
  
  return this.findAll({
    where: {
      status: 'published',
      published_at: {
        [sequelize.Op.gte]: since
      }
    },
    order: [
      [sequelize.literal('(view_count + like_count * 2 + comment_count * 3) * boost_score'), 'DESC'],
      ['published_at', 'DESC']
    ],
    limit: 10,
    ...options
  });
};

SearchIndex.getAutocompleteSuggestions = function(query, limit = 10) {
  const searchQuery = query.toLowerCase().trim();
  
  return sequelize.query(`
    SELECT DISTINCT
      CASE 
        WHEN title ILIKE :query THEN title
        WHEN unnest(tags) ILIKE :query THEN unnest(tags)
        ELSE category
      END as suggestion,
      COUNT(*) as frequency
    FROM (
      SELECT title, tags, category
      FROM search_index
      WHERE status = 'published'
        AND (title ILIKE :queryPattern 
             OR category ILIKE :queryPattern
             OR tags && ARRAY[:query])
    ) t
    GROUP BY suggestion
    ORDER BY frequency DESC, suggestion ASC
    LIMIT :limit
  `, {
    replacements: {
      query: searchQuery,
      queryPattern: `%${searchQuery}%`,
      limit
    },
    type: sequelize.QueryTypes.SELECT
  });
};

SearchIndex.getSearchStats = function(timeframe = '30 days') {
  const since = new Date();
  since.setDate(since.getDate() - (timeframe === '7 days' ? 7 : 30));
  
  return this.findAll({
    where: {
      indexed_at: {
        [sequelize.Op.gte]: since
      }
    },
    attributes: [
      'content_type',
      'category',
      'language',
      [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      [sequelize.fn('AVG', sequelize.col('quality_score')), 'avg_quality'],
      [sequelize.fn('SUM', sequelize.col('view_count')), 'total_views'],
      [sequelize.fn('SUM', sequelize.col('like_count')), 'total_likes']
    ],
    group: ['content_type', 'category', 'language']
  });
};

SearchIndex.reindexContent = async function(contentType, contentId) {
  try {
    let sourceData;
    
    switch (contentType) {
      case 'content':
        const Content = require('./Content');
        sourceData = await Content.findByPk(contentId, {
          include: [{
            model: require('./User'),
            attributes: ['id', 'name']
          }]
        });
        break;
        
      case 'community_post':
        const CommunityPost = require('./CommunityPost');
        sourceData = await CommunityPost.findByPk(contentId, {
          include: [{
            model: require('./User'),
            attributes: ['id', 'name']
          }]
        });
        break;
        
      default:
        throw new Error(`Unsupported content type: ${contentType}`);
    }
    
    if (!sourceData) {
      throw new Error(`Content not found: ${contentType}:${contentId}`);
    }
    
    const indexData = {
      content_type: contentType,
      content_id: contentId,
      title: sourceData.title,
      body: sourceData.body_md || sourceData.body_html,
      excerpt: sourceData.excerpt,
      tags: sourceData.tags || [],
      category: sourceData.category,
      author_id: sourceData.user_id || sourceData.author_id,
      author_name: sourceData.User?.name,
      status: sourceData.status,
      published_at: sourceData.published_at,
      view_count: sourceData.view_count || 0,
      like_count: sourceData.like_count || 0,
      comment_count: sourceData.comment_count || 0
    };
    
    const [searchIndex] = await this.upsert(indexData, {
      returning: true
    });
    
    return searchIndex;
  } catch (error) {
    console.error(`Failed to reindex ${contentType}:${contentId}:`, error);
    throw error;
  }
};

SearchIndex.bulkReindex = async function(contentType = null, batchSize = 100) {
  try {
    const contentTypes = contentType ? [contentType] : ['content', 'community_post'];
    const results = [];
    
    for (const type of contentTypes) {
      let offset = 0;
      let hasMore = true;
      
      while (hasMore) {
        let sourceData;
        
        switch (type) {
          case 'content':
            const Content = require('./Content');
            sourceData = await Content.findAll({
              where: { status: 'published' },
              include: [{
                model: require('./User'),
                attributes: ['id', 'name']
              }],
              limit: batchSize,
              offset,
              order: [['updated_at', 'DESC']]
            });
            break;
            
          case 'community_post':
            const CommunityPost = require('./CommunityPost');
            sourceData = await CommunityPost.findAll({
              where: { status: 'published' },
              include: [{
                model: require('./User'),
                attributes: ['id', 'name']
              }],
              limit: batchSize,
              offset,
              order: [['updated_at', 'DESC']]
            });
            break;
        }
        
        if (sourceData.length === 0) {
          hasMore = false;
          continue;
        }
        
        const indexData = sourceData.map(item => ({
          content_type: type,
          content_id: item.id,
          title: item.title,
          body: item.body_md || item.body_html,
          excerpt: item.excerpt,
          tags: item.tags || [],
          category: item.category,
          author_id: item.user_id || item.author_id,
          author_name: item.User?.name,
          status: item.status,
          published_at: item.published_at,
          view_count: item.view_count || 0,
          like_count: item.like_count || 0,
          comment_count: item.comment_count || 0
        }));
        
        await this.bulkCreate(indexData, {
          updateOnDuplicate: [
            'title', 'body', 'excerpt', 'tags', 'category',
            'author_name', 'status', 'published_at',
            'view_count', 'like_count', 'comment_count',
            'quality_score', 'indexed_at'
          ]
        });
        
        results.push(...indexData);
        offset += batchSize;
        
        if (sourceData.length < batchSize) {
          hasMore = false;
        }
      }
    }
    
    return results;
  } catch (error) {
    console.error('Failed to bulk reindex:', error);
    throw error;
  }
};

SearchIndex.cleanupStaleEntries = async function() {
  try {
    // Remove entries for deleted content
    const staleEntries = await this.findAll({
      attributes: ['id', 'content_type', 'content_id']
    });
    
    const toDelete = [];
    
    for (const entry of staleEntries) {
      let exists = false;
      
      switch (entry.content_type) {
        case 'content':
          const Content = require('./Content');
          exists = await Content.findByPk(entry.content_id) !== null;
          break;
          
        case 'community_post':
          const CommunityPost = require('./CommunityPost');
          exists = await CommunityPost.findByPk(entry.content_id) !== null;
          break;
      }
      
      if (!exists) {
        toDelete.push(entry.id);
      }
    }
    
    if (toDelete.length > 0) {
      await this.destroy({
        where: {
          id: toDelete
        }
      });
    }
    
    return toDelete.length;
  } catch (error) {
    console.error('Failed to cleanup stale search entries:', error);
    throw error;
  }
};

module.exports = SearchIndex;