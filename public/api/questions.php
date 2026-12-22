<?php
/**
 * AvtoZiyo Online - Questions API
 */
require_once __DIR__ . '/../../src/Config.php';
require_once __DIR__ . '/../../src/Database.php';
require_once __DIR__ . '/../../src/Auth.php';

Auth::requireLogin();
header('Content-Type: application/json; charset=utf-8');

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

try {
    switch ($action) {
        case 'list':
            // Savollar ro'yxati (topic bo'yicha)
            $topicId = (int)($_GET['topic_id'] ?? 0);
            $limit = (int)($_GET['limit'] ?? 50);
            $offset = (int)($_GET['offset'] ?? 0);
            
            $where = $topicId ? "WHERE topic_id = :topic_id" : "";
            $params = $topicId ? ['topic_id' => $topicId] : [];
            
            $questions = Database::fetchAll(
                "SELECT id, external_id, question_text, option_a, option_b, option_c, option_d, correct_option, image_url 
                 FROM questions {$where} AND is_active = 1 ORDER BY id LIMIT :limit OFFSET :offset",
                array_merge($params, ['limit' => $limit, 'offset' => $offset])
            );
            
            Auth::jsonResponse(['success' => true, 'data' => $questions]);
            break;

        case 'get':
            // Bitta savol
            $id = (int)($_GET['id'] ?? 0);
            $question = Database::fetchOne(
                "SELECT * FROM questions WHERE id = :id AND is_active = 1",
                ['id' => $id]
            );
            if (!$question) {
                Auth::jsonResponse(['success' => false, 'error' => 'Savol topilmadi'], 404);
            }
            // To'g'ri javobni yashirish (faqat admin/teacher uchun)
            $user = Auth::user();
            if (!in_array($user['role'], ['admin', 'teacher'])) {
                unset($question['correct_option']);
            }
            Auth::jsonResponse(['success' => true, 'data' => $question]);
            break;

        case 'random':
            // Tasodifiy savollar (imtihon uchun)
            $count = (int)($_GET['count'] ?? 20);
            $topicId = (int)($_GET['topic_id'] ?? 0);
            
            $where = $topicId ? "WHERE topic_id = :topic_id" : "";
            $params = $topicId ? ['topic_id' => $topicId] : [];
            
            $questions = Database::fetchAll(
                "SELECT id, external_id, question_text, option_a, option_b, option_c, option_d, image_url 
                 FROM questions {$where} AND is_active = 1 ORDER BY RAND() LIMIT :count",
                array_merge($params, ['count' => $count])
            );
            
            Auth::jsonResponse(['success' => true, 'data' => $questions]);
            break;

        case 'topics':
            // Mavzular ro'yxati
            $topics = Database::fetchAll(
                "SELECT id, external_id, name, description, question_count, sort_order 
                 FROM topics WHERE is_active = 1 ORDER BY sort_order, name"
            );
            Auth::jsonResponse(['success' => true, 'data' => $topics]);
            break;

        default:
            Auth::jsonResponse(['success' => false, 'error' => 'Noma\'lum action'], 400);
    }
} catch (Exception $e) {
    error_log("API Error: " . $e->getMessage());
    Auth::jsonResponse(['success' => false, 'error' => 'Server xatosi'], 500);
}