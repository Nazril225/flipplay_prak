<?php

declare(strict_types=1);

namespace FlipPlay\Services;

use FlipPlay\Models\Media;
use InvalidArgumentException;

/**
 * Service pengelola kumpulan media FlipPlay.
 *
 * Library menyimpan media berdasarkan ID, menyediakan daftar, pencarian
 * judul, dan pengambilan detail. Class ini tidak mengetahui cara
 * menampilkan output; itu tugas entry point CLI.
 */
class Library
{
    /** @var array<int, Media> */
    private array $media = [];

    public function __construct(Media ...$initialMedia)
    {
        foreach ($initialMedia as $media) {
            $this->addMedia($media);
        }
    }

    public function addMedia(Media $media): void
    {
        $mediaId = $media->getId();

        if (array_key_exists($mediaId, $this->media)) {
            throw new InvalidArgumentException(
                sprintf('Media dengan ID %d sudah ada di library.', $mediaId)
            );
        }

        $this->media[$mediaId] = $media;
    }

    /**
     * @return array<int, Media>
     */
    public function listMedia(): array
    {
        return array_values($this->media);
    }

    /**
     * Mencari media berdasarkan potongan judul (parsial, case-insensitive).
     *
     * @return array<int, Media>
     */
    public function findMedia(string $title): array
    {
        $needle = $this->normalizeTitle($title);

        if ($needle === '') {
            return [];
        }

        $matches = [];

        foreach ($this->media as $media) {
            $haystack = $this->normalizeTitle($media->getTitle());

            if (str_contains($haystack, $needle)) {
                $matches[] = $media;
            }
        }

        return $matches;
    }

    public function getMediaDetail(int $id): ?Media
    {
        return $this->media[$id] ?? null;
    }

    public function count(): int
    {
        return count($this->media);
    }

    private function normalizeTitle(string $title): string
    {
        $normalized = trim($title);

        if (function_exists('mb_strtolower')) {
            return mb_strtolower($normalized, 'UTF-8');
        }

        return strtolower($normalized);
    }
}
