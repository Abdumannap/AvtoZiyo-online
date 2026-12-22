<?php
/**
 * AvtoZiyo Online - Authentication
 */
class Auth {
    public static function hashPassword(string $password): string {
        return password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
    }

    public static function verifyPassword(string $password, string $hash): bool {
        return password_verify($password, $hash);
    }

    public static function generateToken(int $length = 32): string {
        return bin2hex(random_bytes($length));
    }

    public static function login(string $login, string $password): ?array {
        $user = Database::fetchOne(
            "SELECT * FROM users WHERE login = :login AND is_active = 1",
            ['login' => $login]
        );
        if (!$user || !self::verifyPassword($password, $user['password_hash'])) {
            return null;
        }
        return self::createSession($user);
    }

    public static function createSession(array $user): array {
        session_regenerate_id(true);
        $_SESSION['user'] = [
            'id' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'],
            'group' => $user['group_name'] ?? '',
            'login' => $user['login'],
        ];
        $_SESSION['csrf_token'] = self::generateToken();
        return $_SESSION['user'];
    }

    public static function logout(): void {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
        }
        session_destroy();
    }

    public static function user(): ?array {
        return $_SESSION['user'] ?? null;
    }

    public static function check(): bool {
        return isset($_SESSION['user']);
    }

    public static function role(string ...$roles): bool {
        $user = self::user();
        return $user && in_array($user['role'], $roles);
    }

    public static function requireRole(string ...$roles): void {
        if (!self::role(...$roles)) {
            self::redirect('/login.php');
        }
    }

    public static function requireLogin(): void {
        if (!self::check()) {
            self::redirect('/login.php');
        }
    }

    public static function csrfToken(): string {
        return $_SESSION['csrf_token'] ?? '';
    }

    public static function verifyCsrf(string $token): bool {
        return hash_equals(self::csrfToken(), $token);
    }

    public static function redirect(string $url): never {
        header("Location: " . Config::APP_URL . $url);
        exit;
    }

    public static function jsonResponse(array $data, int $status = 200): never {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($data, JSON_UNESCAPED_UNICODE);
        exit;
    }
}