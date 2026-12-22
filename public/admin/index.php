<?php
/**
 * AvtoZiyo Online - Admin Panel
 */
require_once __DIR__ . '/../../src/Config.php';
require_once __DIR__ . '/../../src/Auth.php';

session_start();
Auth::requireRole('admin');
$user = Auth::user();
?>
<!DOCTYPE html>
<html lang="uz">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#07080f">
    <title><?= Config::APP_NAME ?> — Admin Panel</title>
    <link rel="stylesheet" href="<?= Config::APP_URL ?>/assets/style.css">
</head>
<body>
<div class="bg-glow" aria-hidden="true"><i></i><i></i><i></i></div>

<header class="topbar">
    <div class="topbar-in">
        <button type="button" class="menu-toggle" id="menu-toggle" aria-label="Menyuni ochish" aria-expanded="false" aria-controls="sidebar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
            </svg>
        </button>
        <a href="<?= Config::APP_URL ?>/admin/" class="brand" id="brand-link" aria-label="Bosh sahifa">
            <img src="<?= Config::APP_URL ?>/assets/AvtoZiyo.png" alt="AvtoZiyo" class="brand-img" width="32" height="32">
            <span class="brand-text"><span id="brand-name">AvtoZiyo</span> <small id="brand-sub">ADMIN</small></span>
        </a>
        <nav class="topnav" id="topnav" aria-label="Asosiy navigatsiya"></nav>
        <div class="lang-switch" id="lang-switch" role="group" aria-label="Alifbo tanlash">
            <button type="button" data-lang="lat" class="on" aria-pressed="true" title="Lotin alifbosi">Lotin</button>
            <button type="button" data-lang="cyr" aria-pressed="false" title="Kirill alifbosi">Кирилл</button>
        </div>
        <div class="userbox" id="userbox"></div>
    </header>

<div class="layout">
    <aside class="sidebar" id="sidebar" aria-label="Bo'limlar">
        <nav class="sidenav" id="sidenav"></nav>
        <div class="sidebar-foot">
            <span>Admin Panel ·</span> <b id="admin-total-users">0</b> foydalanuvchi
            <span class="dot">·</span>
            <b id="admin-total-questions">0</b> savol
        </div>
    </aside>
    <main id="app" class="wrap"></main>
</div>

<div id="toast" class="toast" hidden></div>

<script>
window.USER_DATA = <?= json_encode($user, JSON_UNESCAPED_UNICODE) ?>;
window.API_BASE = '<?= Config::APP_URL ?>/api/';
window.APP_URL = '<?= Config::APP_URL ?>';
</script>
<script src="<?= Config::APP_URL ?>/assets/app-online.js"></script>
</body>
</html>