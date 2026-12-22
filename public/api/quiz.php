<?php
/**
 * AvtoZiyo Online - Quiz API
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
    if ($method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        
        switch ($action) {
            case 'start':
                // Yangi test sessiyasi boshlash
                $mode = $input['mode'] ?? 'practice';  // practice, exam, wrong
                $topicId = $input['topic_id'] ?? null;
                $questionCount = $input['question_count'] ?? 0;
                
                Database::beginTransaction();
                
                // Savollarni tanlash
                if ($mode === 'exam') {
                    $questions = Database::fetchAll(
                        "SELECT id FROM questions WHERE is_active = 1 ORDER BY RAND() LIMIT :count",
                        ['count' => Config::DEFAULT_EXAM_QUESTIONS]
                    );
                } elseif ($mode === 'wrong') {
                    $wrongIds = Database::fetchAll(
                        "SELECT question_id FROM wrong_questions WHERE user_id = :user_id",
                        ['user_id' => $user['id']]
                    );
                    $ids = array_column($wrongIds, 'question_id');
                    if (empty($ids)) {
                        Auth::jsonResponse(['success' => false, 'error' => 'Xato savollar yo\'q'], 400);
                    }
                    $placeholders = implode(',', array_fill(0, count($ids), '?'));
                    $questions = Database::fetchAll(
                        "SELECT id FROM questions WHERE id IN ($placeholders) AND is_active = 1",
                        $ids
                    );
                } else {
                    // practice mode
                    if (!$topicId) {
                        Auth::jsonResponse(['success' => false, 'error' => 'Mavzu tanlanmagan'], 400);
                    }
                    $questions = Database::fetchAll(
                        "SELECT id FROM questions WHERE topic_id = :topic_id AND is_active = 1",
                        ['topic_id' => $topicId]
                    );
                }
                
                $questionIds = array_column($questions, 'id');
                shuffle($questionIds);
                
                // Sessiya yaratish
                $sessionId = Database::insert('quiz_sessions', [
                    'user_id' => $user['id'],
                    'topic_id' => $topicId,
                    'mode' => $mode,
                    'total_questions' => count($questionIds),
                ]);
                
                // Javoblar jadvalini to'ldirish
                foreach ($questionIds as $index => $qid) {
                    $correctOpt = Database::fetchOne(
                        "SELECT correct_option FROM questions WHERE id = :id", 
                        ['id' => $qid]
                    );
                    Database::insert('session_answers', [
                        'session_id' => $sessionId,
                        'question_id' => $qid,
                        'correct_answer' => $correctOpt['correct_option'],
                    ]);
                }
                
                Database::commit();
                
                Auth::jsonResponse([
                    'success' => true,
                    'data' => [
                        'session_id' => $sessionId,
                        'questions' => $questionIds,
                        'total' => count($questionIds),
                        'mode' => $mode,
                    ]
                ]);
                break;

            case 'answer':
                // Javob yuborish
                $sessionId = (int)($input['session_id'] ?? 0);
                $questionId = (int)($input['question_id'] ?? 0);
                $answer = isset($input['answer']) ? (int)$input['answer'] : null;
                $timeSpent = (int)($input['time_spent'] ?? 0);
                
                // Sessiya tekshirish
                $session = Database::fetchOne(
                    "SELECT * FROM quiz_sessions WHERE id = :id AND user_id = :user_id",
                    ['id' => $sessionId, 'user_id' => $user['id']]
                );
                if (!$session) {
                    Auth::jsonResponse(['success' => false, 'error' => 'Sessiya topilmadi'], 404);
                }
                
                // To'g'ri javobni olish
                $correctAnswer = Database::fetchOne(
                    "SELECT correct_answer FROM session_answers WHERE session_id = :sid AND question_id = :qid",
                    ['sid' => $sessionId, 'qid' => $questionId]
                );
                
                if (!$correctAnswer) {
                    Auth::jsonResponse(['success' => false, 'error' => 'Savol sessiyada yo\'q'], 400);
                }
                
                $isCorrect = $answer !== null && $answer === $correctAnswer['correct_answer'];
                
                // Javobni yangilash
                Database::query(
                    "UPDATE session_answers SET user_answer = :answer, is_correct = :correct, time_spent = :time, answered_at = NOW()
                     WHERE session_id = :sid AND question_id = :qid",
                    ['answer' => $answer, 'correct' => $isCorrect, 'time' => $timeSpent, 'sid' => $sessionId, 'qid' => $questionId]
                );
                
                // Xato savollar jadvalini yangilash
                if (!$isCorrect && $answer !== null) {
                    Database::query(
                        "INSERT INTO wrong_questions (user_id, question_id, wrong_count, last_wrong_at)
                         VALUES (:uid, :qid, 1, NOW())
                         ON DUPLICATE KEY UPDATE wrong_count = wrong_count + 1, last_wrong_at = NOW()",
                        ['uid' => $user['id'], 'qid' => $questionId]
                    );
                } elseif ($isCorrect) {
                    Database::query(
                        "DELETE FROM wrong_questions WHERE user_id = :uid AND question_id = :qid",
                        ['uid' => $user['id'], 'qid' => $questionId]
                    );
                }
                
                Auth::jsonResponse(['success' => true, 'data' => ['is_correct' => $isCorrect]]);
                break;

            case 'finish':
                // Testni yakunlash
                $sessionId = (int)($input['session_id'] ?? 0);
                
                $session = Database::fetchOne(
                    "SELECT * FROM quiz_sessions WHERE id = :id AND user_id = :user_id",
                    ['id' => $sessionId, 'user_id' => $user['id']]
                );
                if (!$session) {
                    Auth::jsonResponse(['success' => false, 'error' => 'Sessiya topilmadi'], 404);
                }
                
                // Natijalarni hisoblash
                $stats = Database::fetchOne(
                    "SELECT 
                        COUNT(*) as total,
                        SUM(is_correct = 1) as correct,
                        SUM(is_correct = 0 AND user_answer IS NOT NULL) as wrong,
                        SUM(user_answer IS NULL) as skipped,
                        SUM(time_spent) as total_time
                     FROM session_answers WHERE session_id = :sid",
                    ['sid' => $sessionId]
                );
                
                $correct = (int)($stats['correct'] ?? 0);
                $total = (int)($stats['total'] ?? 0);
                $percentage = $total > 0 ? round($correct / $total * 100, 2) : 0;
                $timeSpent = (int)($stats['total_time'] ?? 0);
                
                // Sessiyani yangilash
                Database::update('quiz_sessions', [
                    'correct_answers' => $correct,
                    'wrong_answers' => (int)($stats['wrong'] ?? 0),
                    'skipped_questions' => (int)($stats['skipped'] ?? 0),
                    'score_percentage' => $percentage,
                    'time_spent' => $timeSpent,
                    'completed_at' => date('Y-m-d H:i:s'),
                ], 'id = :id', ['id' => $sessionId]);
                
                // Progress yangilash (practice mode)
                if ($session['mode'] === 'practice' && $session['topic_id']) {
                    Database::query(
                        "INSERT INTO student_progress (user_id, topic_id, best_score, total_attempts, last_score, last_attempt_at)
                         VALUES (:uid, :tid, :score, 1, :score, NOW())
                         ON DUPLICATE KEY UPDATE 
                            best_score = GREATEST(best_score, :score),
                            total_attempts = total_attempts + 1,
                            last_score = :score,
                            last_attempt_at = NOW()",
                        ['uid' => $user['id'], 'tid' => $session['topic_id'], 'score' => $correct]
                    );
                }
                
                Database::commit();
                
                Auth::jsonResponse([
                    'success' => true,
                    'data' => [
                        'correct' => $correct,
                        'total' => $total,
                        'percentage' => $percentage,
                        'time_spent' => $timeSpent,
                        'passed' => $session['mode'] === 'exam' ? $correct >= (Config::DEFAULT_EXAM_QUESTIONS - Config::DEFAULT_MAX_MISTAKES) : null,
                    ]
                ]);
                break;

            default:
                Auth::jsonResponse(['success' => false, 'error' => 'Noma\'lum action'], 400);
        }
    } catch (Exception $e) {
        Database::rollBack();
        error_log("Quiz API Error: " . $e->getMessage());
        Auth::jsonResponse(['success' => false, 'error' => 'Server xatosi: ' . $e->getMessage()], 500);
    }
} elseif ($method === 'GET') {
    // Sessiya holatini olish
    $sessionId = (int)($_GET['session_id'] ?? 0);
    if ($sessionId) {
        $session = Database::fetchOne(
            "SELECT s.*, 
                (SELECT COUNT(*) FROM session_answers WHERE session_id = s.id AND user_answer IS NOT NULL) as answered,
                (SELECT COUNT(*) FROM session_answers WHERE session_id = s.id AND is_correct = 1) as correct
             FROM quiz_sessions s WHERE s.id = :id AND s.user_id = :uid",
            ['id' => $sessionId, 'uid' => $user['id']]
        );
        if ($session) {
            // Joriy savol
            $current = Database::fetchOne(
                "SELECT sa.*, q.question_text, q.option_a, q.option_b, q.option_c, q.option_d, q.image_url
                 FROM session_answers sa
                 JOIN questions q ON q.id = sa.question_id
                 WHERE sa.session_id = :sid AND sa.user_answer IS NULL
                 ORDER BY sa.id LIMIT 1",
                ['sid' => $sessionId]
            );
            $session['current_question'] = $current;
            Auth::jsonResponse(['success' => true, 'data' => $session]);
        }
    }
    Auth::jsonResponse(['success' => false, 'error' => 'Sessiya topilmadi'], 404);
}