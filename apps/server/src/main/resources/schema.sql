CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'member',
  created_at VARCHAR(40) NOT NULL,
  CONSTRAINT chk_users_role CHECK (role IN ('admin', 'member'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(255) NOT NULL,
  accent VARCHAR(30) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS documents (
  id CHAR(36) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  category_id CHAR(36) NOT NULL,
  summary VARCHAR(500) NOT NULL DEFAULT '',
  tags TEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  owner_id CHAR(36) NOT NULL,
  current_version INT NOT NULL DEFAULT 1,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  published_at VARCHAR(40) NULL,
  INDEX idx_documents_status (status),
  INDEX idx_documents_category (category_id),
  CONSTRAINT fk_documents_category FOREIGN KEY (category_id) REFERENCES categories(id),
  CONSTRAINT fk_documents_owner FOREIGN KEY (owner_id) REFERENCES users(id),
  CONSTRAINT chk_documents_status CHECK (status IN ('draft', 'published'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS document_versions (
  id CHAR(36) PRIMARY KEY,
  document_id CHAR(36) NOT NULL,
  version INT NOT NULL,
  content LONGTEXT NOT NULL,
  word_count INT NOT NULL DEFAULT 0,
  change_note VARCHAR(500) NOT NULL DEFAULT '',
  created_by CHAR(36) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uk_document_version (document_id, version),
  CONSTRAINT fk_versions_document FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS document_sections (
  id CHAR(36) PRIMARY KEY,
  document_id CHAR(36) NOT NULL,
  version INT NOT NULL,
  parent_id CHAR(36) NULL,
  title VARCHAR(500) NOT NULL,
  level INT NOT NULL,
  path TEXT NOT NULL,
  order_index INT NOT NULL DEFAULT 0,
  content LONGTEXT NOT NULL,
  word_count INT NOT NULL DEFAULT 0,
  INDEX idx_sections_version (document_id, version),
  CONSTRAINT fk_sections_version FOREIGN KEY (document_id, version)
    REFERENCES document_versions(document_id, version) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS conversations (
  id CHAR(36) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  title VARCHAR(300) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_conversations_user (user_id, updated_at),
  CONSTRAINT fk_conversations_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS messages (
  id CHAR(36) PRIMARY KEY,
  seq BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
  conversation_id CHAR(36) NOT NULL,
  role VARCHAR(16) NOT NULL,
  content LONGTEXT NOT NULL,
  citations LONGTEXT NOT NULL,
  provider VARCHAR(160) NULL,
  mode VARCHAR(32) NULL,
  latency_ms INT NULL,
  feedback VARCHAR(8) NULL,
  feedback_note VARCHAR(500) NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_messages_conversation (conversation_id, created_at),
  INDEX idx_messages_created (created_at),
  CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT chk_messages_role CHECK (role IN ('user', 'assistant'))
) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id CHAR(36) PRIMARY KEY,
  type VARCHAR(32) NOT NULL,
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  link VARCHAR(500) NULL,
  read_at VARCHAR(40) NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_notifications_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id CHAR(36) PRIMARY KEY,
  actor_id CHAR(36) NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id VARCHAR(64) NULL,
  detail LONGTEXT NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
