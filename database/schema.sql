-- AvtoZiyo Online Database Schema
-- MySQL 8.0+ / MariaDB 10.3+

CREATE DATABASE IF NOT EXISTS `avtoziyo` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `avtoziyo`;

-- Users table
CREATE TABLE `users` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(100) UNIQUE NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `role` ENUM('admin','teacher','student') NOT NULL DEFAULT 'student',
    `group_name` VARCHAR(50) DEFAULT NULL,
    `login` VARCHAR(50) UNIQUE DEFAULT NULL,
    `is_active` BOOLEAN DEFAULT TRUE,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Topics table
CREATE TABLE `topics` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `external_id` VARCHAR(50) UNIQUE DEFAULT NULL,
    `name` VARCHAR(200) NOT NULL,
    `description` TEXT DEFAULT NULL,
    `question_count` INT DEFAULT 0,
    `sort_order` INT DEFAULT 0,
    `is_active` BOOLEAN DEFAULT TRUE,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Questions table
CREATE TABLE `questions` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `external_id` VARCHAR(50) UNIQUE DEFAULT NULL,
    `topic_id` INT NOT NULL,
    `question_text` TEXT NOT NULL,
    `option_a` TEXT NOT NULL,
    `option_b` TEXT NOT NULL,
    `option_c` TEXT NOT NULL,
    `option_d` TEXT NOT NULL,
    `correct_option` TINYINT NOT NULL COMMENT '0=A, 1=B, 2=C, 3=D',
    `image_url` VARCHAR(500) DEFAULT NULL,
    `explanation` TEXT DEFAULT NULL,
    `difficulty` TINYINT DEFAULT 1,
    `is_active` BOOLEAN DEFAULT TRUE,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`topic_id`) REFERENCES `topics`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Quiz Sessions
CREATE TABLE `quiz_sessions` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `user_id` INT NOT NULL,
    `topic_id` INT DEFAULT NULL COMMENT 'NULL = exam (mixed)',
    `mode` ENUM('practice','exam','wrong') NOT NULL,
    `total_questions` INT NOT NULL,
    `correct_answers` INT DEFAULT 0,
    `wrong_answers` INT DEFAULT 0,
    `skipped_questions` INT DEFAULT 0,
    `score_percentage` DECIMAL(5,2) DEFAULT 0,
    `time_spent` INT DEFAULT 0 COMMENT 'seconds',
    `started_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `completed_at` TIMESTAMP DEFAULT NULL,
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`topic_id`) REFERENCES `topics`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Session Answers
CREATE TABLE `session_answers` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `session_id` INT NOT NULL,
    `question_id` INT NOT NULL,
    `user_answer` TINYINT DEFAULT NULL COMMENT '0,1,2,3 or NULL',
    `correct_answer` TINYINT NOT NULL,
    `is_correct` BOOLEAN DEFAULT NULL,
    `time_spent` INT DEFAULT 0,
    `answered_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`session_id`) REFERENCES `quiz_sessions`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Student Progress per Topic
CREATE TABLE `student_progress` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `user_id` INT NOT NULL,
    `topic_id` INT NOT NULL,
    `best_score` INT DEFAULT 0,
    `total_attempts` INT DEFAULT 0,
    `last_score` INT DEFAULT 0,
    `last_attempt_at` TIMESTAMP DEFAULT NULL,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`topic_id`) REFERENCES `topics`(`id`) ON DELETE CASCADE,
    UNIQUE KEY `unique_user_topic` (`user_id`, `topic_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Wrong Questions Tracking
CREATE TABLE `wrong_questions` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `user_id` INT NOT NULL,
    `question_id` INT NOT NULL,
    `wrong_count` INT DEFAULT 1,
    `last_wrong_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON DELETE CASCADE,
    UNIQUE KEY `unique_user_question` (`user_id`, `question_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Exam Settings
CREATE TABLE `exam_settings` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `setting_key` VARCHAR(50) UNIQUE NOT NULL,
    `setting_value` VARCHAR(255) NOT NULL,
    `description` TEXT DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `exam_settings` (`setting_key`, `setting_value`, `description`) VALUES
('exam_question_count', '20', 'Imtihondagi savollar soni'),
('exam_time_minutes', '25', 'Imtihon vaqti (daqiqa)'),
('exam_max_mistakes', '2', 'Maksimal xato ruxsat etiladigan'),
('exam_pass_percentage', '90', 'O\'tish foizi %');

-- Indexes for performance
CREATE INDEX `idx_questions_topic` ON `questions`(`topic_id`);
CREATE INDEX `idx_sessions_user` ON `quiz_sessions`(`user_id`);
CREATE INDEX `idx_sessions_topic` ON `quiz_sessions`(`topic_id`);
CREATE INDEX `idx_answers_session` ON `session_answers`(`session_id`);
CREATE INDEX `idx_progress_user` ON `student_progress`(`user_id`);
CREATE INDEX `idx_wrong_user` ON `wrong_questions`(`user_id`);
CREATE INDEX `idx_questions_active` ON `questions`(`is_active`);
CREATE INDEX `idx_topics_active` ON `topics`(`is_active`);