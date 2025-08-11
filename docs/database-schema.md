# AI HackTools Database Schema

This document describes the database schema for the AI HackTools platform.

## Overview

The AI HackTools platform uses PostgreSQL as its primary database. The schema is designed to support:

- User management and authentication
- Content management system
- Community platform with discussions
- File upload and management
- Subscription and payment processing
- Advanced search functionality
- Content moderation
- Background job processing

## Database Setup

### Quick Setup

```bash
# Install dependencies
npm install

# Setup database (creates database, runs migrations, seeds data)
npm run db:setup
```

### Manual Setup

```bash
# Create database manually
psql -U postgres -c "CREATE DATABASE aihacktools;"

# Run setup script
node scripts/setup-database.js
```

### Reset Database (Development Only)

```bash
# WARNING: This will delete all data!
npm run db:reset
```

## Tables

### Core Tables

#### users
Stores user authentication and basic information.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| username | VARCHAR(50) | Unique username |
| email | VARCHAR(255) | Unique email address |
| password_hash | VARCHAR(255) | Hashed password |
| role | VARCHAR(20) | User role (user, admin, moderator) |
| is_active | BOOLEAN | Account status |
| is_verified | BOOLEAN | Email verification status |
| verification_token | VARCHAR(255) | Email verification token |
| reset_password_token | VARCHAR(255) | Password reset token |
| reset_password_expires | TIMESTAMP | Token expiration |
| last_login | TIMESTAMP | Last login time |
| login_attempts | INTEGER | Failed login attempts |
| locked_until | TIMESTAMP | Account lock expiration |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update time |

**Indexes:**
- `idx_users_email` on email
- `idx_users_username` on username
- `idx_users_role` on role
- `idx_users_is_active` on is_active

#### profiles
Extended user profile information.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| user_id | UUID | Foreign key to users |
| first_name | VARCHAR(100) | First name |
| last_name | VARCHAR(100) | Last name |
| display_name | VARCHAR(100) | Display name |
| bio | TEXT | User biography |
| avatar_url | VARCHAR(500) | Profile picture URL |
| website | VARCHAR(255) | Personal website |
| location | VARCHAR(100) | Location |
| company | VARCHAR(100) | Company name |
| job_title | VARCHAR(100) | Job title |
| skills | TEXT[] | Array of skills |
| social_links | JSONB | Social media links |
| preferences | JSONB | User preferences |
| stats | JSONB | User statistics |
| is_public | BOOLEAN | Profile visibility |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update time |

### Content Management

#### content
Main content table for articles, tutorials, tools, etc.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| author_id | UUID | Foreign key to users |
| title | VARCHAR(255) | Content title |
| slug | VARCHAR(255) | URL-friendly identifier |
| content | TEXT | Main content body |
| excerpt | TEXT | Content summary |
| type | VARCHAR(50) | Content type (post, page, tutorial, tool, resource, news) |
| status | VARCHAR(20) | Publication status (draft, published, archived, pending) |
| featured | BOOLEAN | Featured content flag |
| featured_image | VARCHAR(500) | Featured image URL |
| meta_title | VARCHAR(255) | SEO title |
| meta_description | TEXT | SEO description |
| tags | TEXT[] | Content tags |
| categories | TEXT[] | Content categories |
| difficulty | VARCHAR(20) | Difficulty level (beginner, intermediate, advanced) |
| estimated_read_time | INTEGER | Reading time in minutes |
| view_count | INTEGER | View counter |
| like_count | INTEGER | Like counter |
| comment_count | INTEGER | Comment counter |
| share_count | INTEGER | Share counter |
| seo_score | INTEGER | SEO score |
| content_score | DECIMAL(3,2) | Content quality score |
| ai_generated | BOOLEAN | AI-generated content flag |
| ai_model | VARCHAR(100) | AI model used |
| external_url | VARCHAR(500) | External content URL |
| source | VARCHAR(100) | Content source |
| language | VARCHAR(10) | Content language |
| published_at | TIMESTAMP | Publication time |
| scheduled_at | TIMESTAMP | Scheduled publication |
| expires_at | TIMESTAMP | Content expiration |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update time |

**Features:**
- Auto-generates slug from title
- Full-text search support
- SEO optimization
- Content scheduling

### Community Platform

#### community_posts
Forum-style discussion posts.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| author_id | UUID | Foreign key to users |
| parent_id | UUID | Parent post for replies |
| title | VARCHAR(255) | Post title |
| content | TEXT | Post content |
| type | VARCHAR(20) | Post type (discussion, question, announcement, showcase, help) |
| status | VARCHAR(20) | Post status (active, closed, archived, deleted) |
| is_pinned | BOOLEAN | Pinned post flag |
| is_locked | BOOLEAN | Locked post flag |
| is_solved | BOOLEAN | Solved question flag |
| tags | TEXT[] | Post tags |
| attachments | JSONB | File attachments |
| metadata | JSONB | Additional metadata |
| view_count | INTEGER | View counter |
| reply_count | INTEGER | Reply counter |
| like_count | INTEGER | Like counter |
| dislike_count | INTEGER | Dislike counter |
| report_count | INTEGER | Report counter |
| last_activity | TIMESTAMP | Last activity time |
| last_reply_at | TIMESTAMP | Last reply time |
| last_reply_by | UUID | Last reply author |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update time |

#### comments
Comments on content and community posts.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| author_id | UUID | Foreign key to users |
| content_id | UUID | Foreign key to content (nullable) |
| community_post_id | UUID | Foreign key to community_posts (nullable) |
| parent_id | UUID | Parent comment for nested replies |
| content | TEXT | Comment content |
| status | VARCHAR(20) | Comment status (active, pending, approved, rejected, deleted) |
| is_edited | BOOLEAN | Edit flag |
| edit_reason | VARCHAR(255) | Edit reason |
| like_count | INTEGER | Like counter |
| dislike_count | INTEGER | Dislike counter |
| report_count | INTEGER | Report counter |
| metadata | JSONB | Additional metadata |
| ip_address | INET | Commenter IP address |
| user_agent | TEXT | User agent string |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update time |

### Engagement

#### reactions
User reactions (likes, dislikes, etc.) on content, posts, and comments.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| user_id | UUID | Foreign key to users |
| content_id | UUID | Foreign key to content (nullable) |
| community_post_id | UUID | Foreign key to community_posts (nullable) |
| comment_id | UUID | Foreign key to comments (nullable) |
| type | VARCHAR(20) | Reaction type (like, dislike, love, laugh, angry, sad, wow) |
| created_at | TIMESTAMP | Creation time |

**Constraints:**
- One reaction per user per target
- Must target exactly one entity

### File Management

#### uploads
File upload management.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| uploader_id | UUID | Foreign key to users |
| filename | VARCHAR(255) | System filename |
| original_name | VARCHAR(255) | Original filename |
| file_path | VARCHAR(500) | File system path |
| file_url | VARCHAR(500) | Public URL |
| file_size | BIGINT | File size in bytes |
| mime_type | VARCHAR(100) | MIME type |
| file_type | VARCHAR(50) | File category (image, video, audio, document, archive, other) |
| status | VARCHAR(20) | File status (active, processing, deleted, quarantined) |
| is_public | BOOLEAN | Public access flag |
| is_temporary | BOOLEAN | Temporary file flag |
| metadata | JSONB | File metadata |
| alt_text | VARCHAR(255) | Accessibility text |
| description | TEXT | File description |
| tags | TEXT[] | File tags |
| download_count | INTEGER | Download counter |
| virus_scan_status | VARCHAR(20) | Virus scan status |
| virus_scan_result | JSONB | Scan results |
| content_hash | VARCHAR(64) | SHA-256 hash |
| thumbnail_path | VARCHAR(500) | Thumbnail path |
| expires_at | TIMESTAMP | Expiration time |
| last_accessed | TIMESTAMP | Last access time |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update time |

### Subscription Management

#### plans
Subscription plans.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| name | VARCHAR(100) | Plan name |
| slug | VARCHAR(100) | URL-friendly identifier |
| description | TEXT | Plan description |
| price | DECIMAL(10,2) | Plan price |
| currency | VARCHAR(3) | Currency code |
| billing_interval | VARCHAR(20) | Billing frequency |
| trial_days | INTEGER | Trial period days |
| is_active | BOOLEAN | Plan availability |
| is_featured | BOOLEAN | Featured plan flag |
| stripe_price_id | VARCHAR(255) | Stripe price ID |
| stripe_product_id | VARCHAR(255) | Stripe product ID |
| features | JSONB | Plan features |
| limits | JSONB | Usage limits |
| metadata | JSONB | Additional metadata |
| sort_order | INTEGER | Display order |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update time |

#### subscriptions
User subscriptions.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| user_id | UUID | Foreign key to users |
| plan_id | UUID | Foreign key to plans |
| stripe_subscription_id | VARCHAR(255) | Stripe subscription ID |
| stripe_customer_id | VARCHAR(255) | Stripe customer ID |
| status | VARCHAR(20) | Subscription status |
| current_period_start | TIMESTAMP | Current period start |
| current_period_end | TIMESTAMP | Current period end |
| trial_start | TIMESTAMP | Trial start |
| trial_end | TIMESTAMP | Trial end |
| canceled_at | TIMESTAMP | Cancellation time |
| ended_at | TIMESTAMP | End time |
| price | DECIMAL(10,2) | Subscription price |
| currency | VARCHAR(3) | Currency code |
| billing_interval | VARCHAR(20) | Billing frequency |
| quantity | INTEGER | Subscription quantity |
| metadata | JSONB | Additional metadata |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update time |

### Search and Moderation

#### search_index
Optimized search index.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| content_id | UUID | Foreign key to content (nullable) |
| community_post_id | UUID | Foreign key to community_posts (nullable) |
| title | VARCHAR(255) | Indexed title |
| content_text | TEXT | Indexed content |
| tags | TEXT[] | Indexed tags |
| categories | TEXT[] | Indexed categories |
| author_name | VARCHAR(100) | Author name |
| content_type | VARCHAR(50) | Content type |
| status | VARCHAR(20) | Content status |
| search_vector | tsvector | Full-text search vector |
| popularity_score | DECIMAL(5,2) | Popularity score |
| recency_score | DECIMAL(5,2) | Recency score |
| quality_score | DECIMAL(5,2) | Quality score |
| final_score | DECIMAL(5,2) | Combined score |
| indexed_at | TIMESTAMP | Index time |
| updated_at | TIMESTAMP | Last update time |

#### flags
Content moderation flags.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| flagger_id | UUID | Foreign key to users |
| content_id | UUID | Foreign key to content (nullable) |
| community_post_id | UUID | Foreign key to community_posts (nullable) |
| comment_id | UUID | Foreign key to comments (nullable) |
| user_id | UUID | Foreign key to users for user reports (nullable) |
| reason | VARCHAR(50) | Flag reason |
| description | TEXT | Flag description |
| status | VARCHAR(20) | Flag status |
| moderator_id | UUID | Moderator who handled flag |
| moderator_notes | TEXT | Moderator notes |
| action_taken | VARCHAR(100) | Action taken |
| resolved_at | TIMESTAMP | Resolution time |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update time |

### Background Jobs

#### automation_jobs
Background job queue.

| Column | Type | Description |
|--------|------|-------------|
| id | UUID | Primary key |
| job_type | VARCHAR(50) | Job type |
| status | VARCHAR(20) | Job status |
| priority | INTEGER | Job priority (1-10) |
| payload | JSONB | Job data |
| result | JSONB | Job result |
| error_message | TEXT | Error message |
| retry_count | INTEGER | Retry attempts |
| max_retries | INTEGER | Maximum retries |
| scheduled_at | TIMESTAMP | Scheduled execution |
| started_at | TIMESTAMP | Start time |
| completed_at | TIMESTAMP | Completion time |
| next_retry_at | TIMESTAMP | Next retry time |
| created_by | UUID | Job creator |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update time |

## Functions and Triggers

### Utility Functions

- `update_updated_at_column()`: Updates the `updated_at` timestamp
- `generate_slug(title)`: Generates URL-friendly slugs
- `get_file_type_from_mime(mime_type)`: Determines file type from MIME type
- `cleanup_expired_uploads()`: Removes expired temporary files

### Business Logic Functions

- `is_subscription_active(user_uuid)`: Checks if user has active subscription
- `get_user_current_plan(user_uuid)`: Returns user's current subscription plan
- `get_next_automation_job()`: Retrieves next job from queue

### Triggers

- Auto-update `updated_at` timestamps on all tables
- Auto-generate slugs for content
- Update reaction counts when reactions are added/removed
- Update comment counts when comments are added/removed
- Update search index when content is modified
- Mark comments as edited when content changes

## Default Data

### Default Admin User
- **Username:** admin
- **Email:** admin@aihacktools.com
- **Password:** admin123 (⚠️ Change in production!)
- **Role:** admin

### Default Subscription Plans
1. **Free Plan** - $0/lifetime
2. **Pro Plan** - $19.99/month
3. **Enterprise Plan** - $99.99/month

## Environment Variables

Required database environment variables:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=aihacktools
DB_USER=postgres
DB_PASSWORD=your_password
DB_SSL=false
```

## Maintenance

### Regular Maintenance Tasks

1. **Clean up expired files:**
   ```sql
   SELECT cleanup_expired_uploads();
   ```

2. **Update search index:**
   ```sql
   -- Automatically updated via triggers
   ```

3. **Archive old data:**
   ```sql
   -- Custom archival logic as needed
   ```

### Performance Optimization

- All tables have appropriate indexes
- Full-text search uses GIN indexes
- JSONB columns use GIN indexes for efficient querying
- Foreign key constraints ensure data integrity
- Triggers maintain denormalized counters for performance

## Security Considerations

- All passwords are hashed using bcrypt
- User sessions are managed securely
- File uploads are scanned for viruses
- Content is sanitized to prevent XSS
- Rate limiting prevents abuse
- User input is validated and sanitized

## Backup and Recovery

Recommended backup strategy:

```bash
# Daily backup
pg_dump -h localhost -U postgres aihacktools > backup_$(date +%Y%m%d).sql

# Restore from backup
psql -h localhost -U postgres aihacktools < backup_20240101.sql
```