<?php
/**
 * AvtoZiyo Online - Admin API
 */
require_once __DIR__ . '/../../src/Config.php';
require_once __DIR__ . '/../../src/Database.php';
require_once __DIR__ . '/../../src/Auth.php';

Auth::requireRole('admin');
header('Content-Type: application/json; charset=utf-8');

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

try {
    // USERS
    if ($action === 'users_list') {
        $users = Database::fetchAll(
            "SELECT id, name, email, role, group_name, login, is_active, created_at 
             FROM users ORDER BY created_at DESC"
        );
        Auth::jsonResponse(['success' => true, 'data' => $users]);
    }
    elseif ($action === 'user_create' && $method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $passwordHash = Auth::hashPassword($input['password']);
        $id = Database::insert('users', [
            'name' => $input['name'],
            'email' => $input['email'],
            'password_hash' => $passwordHash,
            'role' => $input['role'],
            'group_name' => $input['group_name'] ?? '',
            'login' => $input['login'],
        ]);
        Auth::jsonResponse(['success' => true, 'data' => ['id' => $id]]);
    }
    elseif ($action === 'user_update' && $method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $id = (int)$input['id'];
        $data = [
            'name' => $input['name'],
            'email' => $input['email'],
            'role' => $input['role'],
            'group_name' => $input['group_name'] ?? '',
            'login' => $input['login'],
            'is_active' => (int)($input['is_active'] ?? 1),
        ];
        if (!empty($input['password'])) {
            $data['password_hash'] = Auth::hashPassword($input['password']);
        }
        Database::update('users', $data, 'id = :id', ['id' => $id]);
        Auth::jsonResponse(['success' => true]);
    }
    elseif ($action === 'user_delete' && $method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        Database::delete('users', 'id = :id', ['id' => (int)$input['id']]);
        Auth::jsonResponse(['success' => true]);
    }

    // TOPICS
    elseif ($action === 'topics_list') {
        $topics = Database::fetchAll(
            "SELECT t.*, COUNT(q.id) as question_count 
             FROM topics t 
             LEFT JOIN questions q ON q.topic_id = t.id AND q.is_active = 1
             GROUP BY t.id ORDER BY t.sort_order, t.name"
        );
        Auth::jsonResponse(['success' => true, 'data' => $topics]);
    }
    elseif ($action === 'topic_create' && $method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $id = Database::insert('topics', [
            'external_id' => $input['external_id'] ?? null,
            'name' => $input['name'],
            'description' => $input['description'] ?? '',
            'sort_order' => (int)($input['sort_order'] ?? 0),
        ]);
        Auth::jsonResponse(['success' => true, 'data' => ['id' => $id]]);
    }
    elseif ($action === 'topic_update' && $method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $id = (int)$input['id'];
        Database::update('topics', [
            'name' => $input['name'],
            'description' => $input['description'] ?? '',
            'sort_order' => (int)($input['sort_order'] ?? 0),
            'is_active' => (int)($input['is_active'] ?? 1),
        ], 'id = :id', ['id' => $id]);
        Auth::jsonResponse(['success' => true]);
    }
    elseif ($action === 'topic_delete' && $method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        Database::delete('topics', 'id = :id', ['id' => (int)$input['id']]);
        Auth::jsonResponse(['success' => true]);
    }

    // QUESTIONS
    elseif ($action === 'questions_list') {
        $topicId = (int)($_GET['topic_id'] ?? 0);
        $limit = (int)($_GET['limit'] ?? 50);
        $offset = (int)($_GET['offset'] ?? 0);
        $where = $topicId ? "WHERE q.topic_id = :topic_id" : "";
        $params = $topicId ? ['topic_id' => $topicId] : [];
        
        $questions = Database::fetchAll(
            "SELECT q.*, t.name as topic_name 
             FROM questions q
             LEFT JOIN topics t ON t.id = q.topic_id
             {$where} ORDER BY q.id DESC LIMIT :limit OFFSET :offset",
            array_merge($params, ['limit' => $limit, 'offset' => $offset])
        );
        Auth::jsonResponse(['success' => true, 'data' => $questions]);
    }
    elseif ($action === 'question_create' && $method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $id = Database::insert('questions', [
            'external_id' => $input['external_id'] ?? null,
            'topic_id' => (int)$input['topic_id'],
            'question_text' => $input['question_text'],
            'option_a' => $input['option_a'],
            'option_b' => $input['option_b'],
            'option_c' => $input['option_c'],
            'option_d' => $input['option_d'],
            'correct_option' => (int)$input['correct_option'],
            'image_url' => $input['image_url'] ?? '',
            'explanation' => $input['explanation'] ?? '',
            'difficulty' => (int)($input['difficulty'] ?? 1),
        ]);
        // Topic savollar sonini yangilash
        Database::query(
            "UPDATE topics SET question_count = (SELECT COUNT(*) FROM questions WHERE topic_id = :tid) WHERE id = :tid",
            ['tid' => (int)$input['topic_id']]
        );
        Auth::jsonResponse(['success' => true, 'data' => ['id' => $id]]);
    }
    elseif ($action === 'question_update' && $method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $id = (int)$input['id'];
        Database::update('questions', [
            'topic_id' => (int)$input['topic_id'],
            'question_text' => $input['question_text'],
            'option_a' => $input['option_a'],
            'option_b' => $input['option_b'],
            'option_c' => $input['option_c'],
            'option_d' => $input['option_d'],
            'correct_option' => (int)$input['correct_option'],
            'image_url' => $input['image_url'] ?? '',
            'explanation' => $input['explanation'] ?? '',
            'difficulty' => (int)($input['difficulty'] ?? 1),
            'is_active' => (int)($input['is_active'] ?? 1),
        ], 'id = :id', ['id' => $id]);
        Auth::jsonResponse(['success' => true]);
    }
    elseif ($action === 'question_delete' && $method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        $id = (int)$input['id'];
        $q = Database::fetchOne("SELECT topic_id FROM questions WHERE id = :id", ['id' => $id]);
        Database::delete('questions', 'id = :id', ['id' => $id]);
        if ($q) {
            Database::query(
                "UPDATE topics SET question_count = (SELECT COUNT(*) FROM questions WHERE topic_id = :tid) WHERE id = :tid",
                ['tid' => $q['topic_id']]
            );
        }
        Auth::jsonResponse(['success' => true]);
    }

    // STATS
    elseif ($action === 'stats') {
        $stats = [];
        $stats['total_users'] = Database::fetchOne("SELECT COUNT(*) as c FROM users")['c'];
        $stats['total_students'] = Database::fetchOne("SELECT COUNT(*) as c FROM users WHERE role='student'")['c'];
        $stats['total_teachers'] = Database::fetchOne("SELECT COUNT(*) as c FROM users WHERE role='teacher'")['c'];
        $stats['total_questions'] = Database::fetchOne("SELECT COUNT(*) as c FROM questions WHERE is_active=1")['c'];
        $stats['total_topics'] = Database::fetchOne("SELECT COUNT(*) as c FROM topics WHERE is_active=1")['c'];
        $stats['total_tests'] = Database::fetchOne("SELECT COUNT(*) as c FROM quiz_sessions WHERE completed_at IS NOT NULL")['c'];
        $stats['avg_score'] = Database::fetchOne("SELECT AVG(score_percentage) as avg FROM quiz_sessions WHERE completed_at IS NOT NULL")['avg'];
        Auth::jsonResponse(['success' => true, 'data' => $stats]);
    }

    else {
        Auth::jsonResponse(['success' => false, 'error' => 'Noma\'lum action'], 400);
    }
} catch (Exception $e) {
    error_log("Admin API Error: " . $e->getMessage());
    Auth::jsonResponse(['success' => false, 'error' => 'Server xatosi'], 500);
}