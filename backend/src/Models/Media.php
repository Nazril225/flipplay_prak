<?php

declare(strict_types=1);

namespace FlipPlay\Models;

/**
 * Entitas dasar media FlipPlay.
 *
 * Class ini tidak dapat diinstansiasi langsung. Media konkret wajib
 * mengimplementasikan getType(), misalnya Anime.
 */
abstract class Media
{
    private int $id;
    private string $title;

    /** @var list<string> */
    private array $genres;

    private string $status;
    private int $releaseYear;

    /**
     * @param list<string> $genres
     */
    public function __construct(
        int $id,
        string $title,
        array $genres,
        string $status,
        int $releaseYear
    ) {
        $this->id = $id;
        $this->title = $title;
        $this->genres = array_values($genres);
        $this->status = $status;
        $this->releaseYear = $releaseYear;
    }

    public function getId(): int
    {
        return $this->id;
    }

    public function getTitle(): string
    {
        return $this->title;
    }

    /**
     * @return list<string>
     */
    public function getGenres(): array
    {
        return $this->genres;
    }

    public function getStatus(): string
    {
        return $this->status;
    }

    public function getReleaseYear(): int
    {
        return $this->releaseYear;
    }

    abstract public function getType(): string;

    public function getDetail(): string
    {
        return sprintf(
            '%s | %s | Genre: %s | Status: %s | Tahun: %d',
            $this->getType(),
            $this->title,
            $this->formatGenres(),
            $this->status,
            $this->releaseYear
        );
    }

    protected function formatGenres(): string
    {
        return $this->genres === [] ? '-' : implode(', ', $this->genres);
    }
}
