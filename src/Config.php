<?php
/**
 * AvtoZiyo Online - Configuration
 */
class Config {
    // Database
    const DB_HOST = 'localhost';
    const DB_NAME = 'avtoziyo';
    const DB_USER = 'root';
    const DB_PASS = '';
    const DB_CHARSET = 'utf8mb4';

    // App
    const APP_NAME = 'AvtoZiyo';
    const APP_URL = 'https://avtoziyo.xuss.uz';  // O'zgartiring
    const SESSION_LIFETIME = 86400 * 30;  // 30 kun

    // Security
    const PASSWORD_MIN_LENGTH = 6;
    const CSRF_TOKEN_NAME = 'csrf_token';

    // Pagination
    const ITEMS_PER_PAGE = 20;

    // Exam defaults
    const DEFAULT_EXAM_QUESTIONS = 20;
    const DEFAULT_EXAM_TIME = 25;  // minutes
    const DEFAULT_MAX_MISTAKES = 2;
    const DEFAULT_PASS_PERCENTAGE = 90;

    // Roles
    const ROLES = ['admin', 'teacher', 'student'];

    // Helper
    public static function get(string $key, mixed $default = null): mixed {
        return self::${$key} ?? $default;
    }
}