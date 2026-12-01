<?php

declare(strict_types=1);

namespace FlipPlay\Models;

/**
 * Media konkret untuk anime.
 *
 * Anime mewarisi seluruh data dasar Media, lalu menambahkan jumlah
 * episode dan studio produksi.
 */
class Anime extends Media
{
    private ?int $episodes;
    private string $studio;

    /**
     * @param list<string> $genres
     */
    public function __construct(
        int $id,
        string $title,
        array $genres,
        string $status,
        int $releaseYear,
        ?int $episodes,
        string $studio
    ) {
        parent::__construct($id, $title, $genres, $status, $releaseYear);

        $this->episodes = $episodes;
        $this->studio = $studio;
    }

    public function getEpisodes(): ?int
    {
        return $this->episodes;
    }

    public function getStudio(): string
    {
        return $this->studio;
    }

    public function getType(): string
    {
        return 'Anime';
    }

    public function getDetail(): string
    {
        $episodes = $this->episodes === null
            ? 'belum diketahui'
            : (string) $this->episodes;

        return parent::getDetail() . sprintf(
            ' | Episode: %s | Studio: %s',
            $episodes,
            $this->studio
        );
    }
}
