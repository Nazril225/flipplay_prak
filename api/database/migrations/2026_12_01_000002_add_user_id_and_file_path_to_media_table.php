<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (DB::connection()->getDriverName() === 'sqlite') {
            DB::statement(
                'ALTER TABLE "media" ADD COLUMN "user_id" INTEGER NULL REFERENCES "users"("id") ON DELETE SET NULL'
            );
            DB::statement('ALTER TABLE "media" ADD COLUMN "file_path" VARCHAR NULL');
        } else {
            Schema::table('media', function (Blueprint $table) {
                $table->foreignId('user_id')
                    ->nullable()
                    ->constrained('users')
                    ->nullOnDelete();
                $table->string('file_path')->nullable();
            });
        }

        Schema::table('media', function (Blueprint $table) {
            $table->index('user_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (DB::connection()->getDriverName() === 'sqlite') {
            DB::statement('DROP INDEX IF EXISTS "media_user_id_index"');
            DB::statement('ALTER TABLE "media" DROP COLUMN "user_id"');
            DB::statement('ALTER TABLE "media" DROP COLUMN "file_path"');

            return;
        }

        Schema::table('media', function (Blueprint $table) {
            $table->dropForeign(['user_id']);
            $table->dropIndex(['user_id']);
            $table->dropColumn(['user_id', 'file_path']);
        });
    }
};
