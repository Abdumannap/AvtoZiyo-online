<?php
/**
 * AvtoZiyo Online - Login / Role Selection
 */
require_once __DIR__ . '/../src/Config.php';
require_once __DIR__ . '/../src/Auth.php';

session_start();

if (Auth::check()) {
    $user = Auth::user();
    $redirect = match($user['role']) {
        'admin' => '/admin/',
        'teacher' => '/teacher/',
        'student' => '/student/',
        default => '/student/',
    };
    header("Location: " . Config::APP_URL . $redirect);
    exit;
}

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $login = trim($_POST['login'] ?? '');
    $password = $_POST['password'] ?? '';
    
    if ($login && $password) {
        $user = Auth::login($login, $password);
        if ($user) {
            $redirect = match($user['role']) {
                'admin' => '/admin/',
                'teacher' => '/teacher/',
                'student' => '/student/',
                default => '/student/',
            };
            header("Location: " . Config::APP_URL . $redirect);
            exit;
        }
        $error = 'Login yoki parol noto\'g\'ri';
    } else {
        $error = 'Login va parolni kiriting';
    }
}
?>
<!DOCTYPE html>
<html lang="uz">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#07080f">
    <title>AvtoZiyo — Kirish</title>
    <link rel="stylesheet" href="<?= Config::APP_URL ?>/assets/style.css">
</head>
<body>
<div class="bg-glow" aria-hidden="true"><i></i><i></i><i></i></div>

<main class="auth-main">
    <div class="auth-box">
        <div class="auth-header">
            <img src="<?= Config::APP_URL ?>/assets/AvtoZiyo.png" alt="AvtoZiyo" class="auth-logo" width="64" height="64">
            <h1>AvtoZiyo</h1>
            <p class="auth-subtitle">Haydovchilik imtihonlari tayyorgarlik platformasi</p>
        </div>

        <?php if ($error): ?>
            <div class="alert alert-error"><?= htmlspecialchars($error) ?></div>
        <?php endif; ?>

        <form method="POST" class="auth-form" id="loginForm">
            <div class="form-group">
                <label for="login">Login</label>
                <input type="text" id="login" name="login" class="form-control" placeholder="Loginni kiriting" required autocomplete="username">
            </div>
            <div class="form-group">
                <label for="password">Parol</label>
                <input type="password" id="password" name="password" class="form-control" placeholder="Parolni kiriting" required autocomplete="current-password">
            </div>
            <button type="submit" class="btn btn-primary btn-block">Kirish</button>
        </form>

        <div class="auth-footer">
            <p>Demo hisoblar:</p>
            <div class="demo-accounts">
                <button type="button" class="demo-btn" data-login="admin" data-pass="admin123">Admin</button>
                <button type="button" class="demo-btn" data-login="teacher" data-pass="teacher123">Ustoz</button>
                <button type="button" class="demo-btn" data-login="student" data-pass="student123">Talaba</button>
            </div>
        </div>
    </div>
</main>

<script>
document.getElementById('loginForm').addEventListener('submit', function(e) {
    const btn = this.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Kirish...';
});

document.querySelectorAll('.demo-btn').forEach(btn => {
    btn.addEventListener('click', function() {
        document.getElementById('login').value = this.dataset.login;
        document.getElementById('password').value = this.dataset.pass;
    });
});
</script>
</body>
</html>