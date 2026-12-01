<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('media', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->string('type', 32);
            $table->json('genres');
            $table->string('status', 50);
            $table->unsignedSmallInteger('release_year');
            $table->unsignedInteger('episodes')->nullable();
            $table->string('studio')->nullable();
            $table->decimal('score', 3, 1)->nullable();
            $table->text('synopsis')->nullable();
            $table->string('poster_url', 2048)->nullable();
            $table->timestamps();

            $table->index('title');
            $table->index(['type', 'release_year']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('media');
    }
};
