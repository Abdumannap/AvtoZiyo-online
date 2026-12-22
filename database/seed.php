<?php
/**
 * AvtoZiyo Online - Seed Script
 * Import questions from data.js format to MySQL
 * 
 * Usage: php seed.php
 */
require_once __DIR__ . '/../src/Config.php';
require_once __DIR__ . '/../src/Database.php';

// Read data.js and convert to PHP array
// data.js format: window.OFFLINE_DATA = { meta: {...}, sections: [...], questions: {...} }

// Since data.js is JavaScript, we need to parse it
// Option 1: Convert data.js to PHP array manually
// Option 2: Use a JSON version of data.js
// Option 3: Parse the JS file directly (complex)

// For now, we'll create a PHP array version of the data
// You need to convert data.js to data.php first

// Example structure of data.php:
/*
<?php
return [
    'meta' => [
        'total' => 1351,
        'templates' => 253,
        'images' => 800,
        'generated' => '2026-12-19',
        'schema' => 2
    ],
    'sections' => [
        [
            'id' => 'topics3',
            'group' => 'topics',
            'unit' => 'mavzu',
            'title' => 'Mavzular',
            'short' => 'Mavzular',
            'desc' => '47 mavzu — boblari bo\'yicha taqsimlangan testlar',
            'items' => [
                ['id' => '556', 'name' => 'Umumiy qoidalar', 'qs' => ['228','582',...]],
                // ... 47 topics
            ]
        ]
    ],
    'questions' => [
        '228' => ['Savol matni?', ['A','B','C','D'], 0, 'image_url_or_null'],
        // ... 1351 questions
    ]
];
*/

// Run this script after creating data.php
if (!file_exists(__DIR__ . '/../data.php')) {
    die("Error: data.php not found. Please convert data.js to data.php first.\n");
}

$data = include __DIR__ . '/../data.php';

if (!$data || !isset($data['sections']) || !isset($data['questions'])) {
    die("Error: Invalid data structure\n");
}

echo "Starting seed...\n";

try {
    // Clear existing data (optional - comment out if you want to keep)
    // Database::query("SET FOREIGN_KEY_CHECKS=0");
    // Database::query("TRUNCATE TABLE session_answers");
    // Database::query("TRUNCATE TABLE quiz_sessions");
    // Database::query("TRUNCATE TABLE student_progress");
    // Database::query("TRUNCATE TABLE wrong_questions");
    // Database::query("TRUNCATE TABLE questions");
    // Database::query("TRUNCATE TABLE topics");
    // Database::query("TRUNCATE TABLE users");
    // Database::query("SET FOREIGN_KEY_CHECKS=1");

    // Insert topics
    echo "Inserting topics...\n";
    $topicMap = []; // external_id => internal_id
    foreach ($data['sections'] as $section) {
        if ($section['id'] !== 'topics3') continue; // Only topics3
        foreach ($section['items'] as $item) {
            $topicId = Database::insert('topics', [
                'external_id' => $item['id'],
                'name' => $item['name'],
                'description' => '',
                'question_count' => count($item['qs']),
                'sort_order' => 0,
                'is_active' => true,
            ]);
            $topicMap[$item['id']] = $topicId;
            echo "  Topic: {$item['name']} (ID: $topicId) - {$item['qs']} questions\n";
        }
    }

    // Insert questions
    echo "\nInserting questions...\n";
    $count = 0;
    foreach ($data['questions'] as $extId => $qData) {
        // Find which topic this question belongs to
        $topicId = null;
        foreach ($topicMap as $extTopicId => $internalId) {
            // Check if question is in this topic's qs array
            // We need to find which topic contains this question
            // For simplicity, we'll check all sections
        }
        
        // Better: iterate through sections to find topic
        $foundTopicId = null;
        foreach ($data['sections'] as $section) {
            if ($section['id'] !== 'topics3') continue;
            foreach ($section['items'] as $item) {
                if (in_array($extId, $item['qs'])) {
                    $foundTopicId = $topicMap[$item['id']];
                    break 2;
                }
            }
        }
        
        if (!$foundTopicId) {
            echo "Warning: Question $extId not found in any topic\n";
            continue;
        }

        $q = $qData;
        // q format: [text, [options], correctIndex, imageUrl?]
        if (!is_array($q) || count($q) < 3) {
            echo "Warning: Invalid question format for $extId\n";
            continue;
        }

        $text = $q[0];
        $options = $q[1];
        $correct = $q[2];
        $image = $q[3] ?? null;

        if (!is_array($options) || count($options) !== 4) {
            echo "Warning: Invalid options for question $extId\n";
            continue;
        }

        Database::insert('questions', [
            'external_id' => $extId,
            'topic_id' => $foundTopicId,
            'question_text' => $text,
            'option_a' => $options[0],
            'option_b' => $options[1],
            'option_c' => $options[2],
            'option_d' => $options[3],
            'correct_option' => $correct,
            'image_url' => $image,
            'explanation' => '',
            'difficulty' => 1,
            'is_active' => true,
        ]);

        $count++;
        if ($count % 100 === 0) {
            echo "  Inserted $count questions...\n";
        }
    }

    echo "\nDone! Inserted $count questions.\n";

    // Update topic question counts
    echo "Updating topic counts...\n";
    foreach ($topicMap as $extId => $internalId) {
        Database::query(
            "UPDATE topics SET question_count = (SELECT COUNT(*) FROM questions WHERE topic_id = :tid) WHERE id = :tid",
            ['tid' => $internalId]
        );
    }

    // Create default admin user
    echo "\nCreating default users...\n";
    require_once __DIR__ . '/../src/Auth.php';
    
    $users = [
        ['name' => 'Admin', 'email' => 'admin@avtoziyo.uz', 'password' => 'admin123', 'role' => 'admin', 'group_name' => '', 'login' => 'admin'],
        ['name' => 'Ustoz', 'email' => 'teacher@avtoziyo.uz', 'password' => 'teacher123', 'role' => 'teacher', 'group_name' => '', 'login' => 'teacher'],
        ['name' => 'Talaba', 'email' => 'student@avtoziyo.uz', 'password' => 'student123', 'role' => 'student', 'group_name' => '1-guruh', 'login' => 'student'],
    ];

    foreach ($users as $u) {
        $existing = Database::fetchOne("SELECT id FROM users WHERE login = :login", ['login' => $u['login']]);
        if (!$existing) {
            $hash = Auth::hashPassword($u['password']);
            Database::insert('users', [
                'name' => $u['name'],
                'email' => $u['email'],
                'password_hash' => $hash,
                'role' => $u['role'],
                'group_name' => $u['group_name'],
                'login' => $u['login'],
            ]);
            echo "Created user: {$u['login']} ({$u['role']})\n";
        } else {
            echo "User {$u['login']} already exists\n";
        }
    }

    echo "\n✅ Seed completed successfully!\n";

} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
    echo "Trace: " . $e->getTraceAsString() . "\n";
}