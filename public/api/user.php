<?php
/**
 * AvtoZiyo Online - User/Progress API
 */
require_once __DIR__ . '/../../src/Config.php';
require_once __DIR__ . '/../../src/Database.php';
require_once __DIR__ . '/../../src/Auth.php';

Auth::requireLogin();
header('Content-Type: application/json; charset=utf-8');

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$user = Auth::user();

try {
    switch ($action) {
        case 'profile':
            // Foydalanuvchi profili
            $profile = Database::fetchOne(
                "SELECT id, name, email, role, group_name, login, created_at FROM users WHERE id = :id",
                ['id' => $user['id']]
            );
            Auth::jsonResponse(['success' => true, 'data' => $profile]);
            break;

        case 'progress':
            // Foydalanuvchi progressi (barcha mavzular bo'yicha)
            $progress = Database::fetchAll(
                "SELECT sp.*, t.name as topic_name, t.question_count
                 FROM student_progress sp
                 JOIN topics t ON t.id = sp.topic_id
                 WHERE sp.user_id = :uid
                 ORDER BY sp.last_attempt_at DESC",
                ['uid' => $user['id']]
            );
            Auth::jsonResponse(['success' => true, 'data' => $progress]);
            break;

        case 'wrong_questions':
            // Xato savollar
            $wrong = Database::fetchAll(
                "SELECT wq.*, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.correct_option, q.image_url, t.name as topic_name
                 FROM wrong_questions wq
                 JOIN questions q ON q.id = wq.question_id
                 JOIN topics t ON t.id = q.topic_id
                 WHERE wq.user_id = :uid
                 ORDER BY wq.last_wrong_at DESC",
                ['uid' => $user['id']]
            );
            Auth::jsonResponse(['success' => true, 'data' => $wrong]);
            break;

        case 'history':
            // Test tarixi
            $limit = (int)($_GET['limit'] ?? 20);
            $offset = (int)($_GET['offset'] ?? 0);
            $history = Database::fetchAll(
                "SELECT qs.*, t.name as topic_name
                 FROM quiz_sessions qs
                 LEFT JOIN topics t ON t.id = qs.topic_id
                 WHERE qs.user_id = :uid
                 ORDER BY qs.started_at DESC
                 LIMIT :limit OFFSET :offset",
                ['uid' => $user['id'], 'limit' => $limit, 'offset' => $offset]
            );
            Auth::jsonResponse(['success' => true, 'data' => $history]);
            break;

        case 'stats':
            // Umumiy statistika
            $stats = Database::fetchOne(
                "SELECT 
                    COUNT(DISTINCT qs.id) as total_tests,
                    SUM(qs.correct_answers) as total_correct,
                    SUM(qs.wrong_answers) as total_wrong,
                    AVG(qs.score_percentage) as avg_percentage,
                    SUM(qs.time_spent) as total_time,
                    MAX(qs.completed_at) as last_activity
                 FROM quiz_sessions qs
                 WHERE qs.user_id = :uid AND qs.completed_at IS NOT NULL",
                ['uid' => $user['id']]
            );
            $wrongCount = Database::fetchOne(
                "SELECT COUNT(*) as count FROM wrong_questions WHERE user_id = :uid",
                ['uid' => $user['id']]
            );
            $stats['wrong_questions'] = (int)($wrongCount['count'] ?? 0);
            Auth::jsonResponse(['success' => true, 'data' => $stats]);
            break;

        default:
            Auth::jsonResponse(['success' => false, 'error' => 'Noma\'lum action'], 400);
    }
} catch (Exception $e) {
    error_log("User API Error: " . $e->getMessage());
    Auth::jsonResponse(['success' => false, 'error' => 'Server xatosi'], 500);
}