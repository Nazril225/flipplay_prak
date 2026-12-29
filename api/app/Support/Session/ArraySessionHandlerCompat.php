<?php

namespace App\Support\Session;

use SessionHandlerInterface;
use SessionIdInterface;
use SessionUpdateTimestampHandlerInterface;

/**
 * In-memory session handler that is safe to load on PHP 8.6+.
 *
 * Laravel 12.74's built-in session handlers do not implement create_sid()
 * yet, which triggers a warning on PHP 8.6. Laravel converts that warning
 * into an exception whenever the framework resolves the session store, even
 * for stateless JSON API responses. FlipPlay authenticates with JWT and does
 * not rely on server-side sessions, so this handler acts only as a
 * compatibility shim on PHP 8.6+.
 */
class ArraySessionHandlerCompat implements SessionHandlerInterface, SessionIdInterface, SessionUpdateTimestampHandlerInterface
{
    /**
     * @var array<string, string>
     */
    private array $storage = [];

    public function open(string $path, string $name): bool
    {
        return true;
    }

    public function close(): bool
    {
        return true;
    }

    public function read(string $id): string|false
    {
        return $this->storage[$id] ?? '';
    }

    public function write(string $id, string $data): bool
    {
        $this->storage[$id] = $data;

        return true;
    }

    public function destroy(string $id): bool
    {
        unset($this->storage[$id]);

        return true;
    }

    public function gc(int $max_lifetime): int|false
    {
        return 0;
    }

    public function create_sid(): string
    {
        return bin2hex(random_bytes(20));
    }

    public function validateId(string $id): bool
    {
        return isset($this->storage[$id]);
    }

    public function updateTimestamp(string $id, string $data): bool
    {
        return $this->write($id, $data);
    }
}
