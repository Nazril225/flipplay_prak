<?php

declare(strict_types=1);

namespace FlipPlay\Models;

/**
 * Pengguna FlipPlay dan koleksi media pribadinya.
 */
class User
{
    private int $id;
    private string $name;
    private string $email;

    /** @var array<int, Media> */
    private array $collection = [];

    public function __construct(int $id, string $name, string $email)
    {
        $this->id = $id;
        $this->name = $name;
        $this->email = $email;
    }

    public function getId(): int
    {
        return $this->id;
    }

    public function getName(): string
    {
        return $this->name;
    }

    public function getEmail(): string
    {
        return $this->email;
    }

    public function addToCollection(Media $media): void
    {
        $mediaId = $media->getId();

        // Media dengan ID yang sama tidak disimpan dua kali.
        if ($this->hasMedia($mediaId)) {
            return;
        }

        $this->collection[$mediaId] = $media;
    }

    /**
     * @return array<int, Media>
     */
    public function getCollection(): array
    {
        return array_values($this->collection);
    }

    public function getCollectionCount(): int
    {
        return count($this->collection);
    }

    public function hasMedia(int $mediaId): bool
    {
        return array_key_exists($mediaId, $this->collection);
    }
}
