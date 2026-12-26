package com.bodygarage.app.data.local

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Transaction
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

/**
 * Compile-time verified, parameterized Room DAO for Body Garage local-first SQLite storage.
 * All workout log mutations execute atomically inside @Transaction blocks.
 */
@Dao
interface BodyGarageDao {

    // User Profiles
    @Query("SELECT * FROM user_profiles WHERE id = :id LIMIT 1")
    suspend fun getProfile(id: String = "primary_user"): UserProfileEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertProfile(profile: UserProfileEntity)

    // Workout Programs
    @Query("SELECT * FROM workout_programs WHERE user_id = :userId ORDER BY is_active DESC, created_at DESC")
    suspend fun getPrograms(userId: String = "primary_user"): List<WorkoutProgramEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPrograms(programs: List<WorkoutProgramEntity>)

    // Daily Workouts
    @Query("SELECT * FROM daily_workouts WHERE workout_date = :date")
    suspend fun getWorkoutsForDate(date: String): List<DailyWorkoutEntity>

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertDailyWorkoutIgnore(workout: DailyWorkoutEntity): Long

    @Query("UPDATE daily_workouts SET status = :status, started_at = COALESCE(started_at, :startedAt), completed_at = :completedAt WHERE id = :workoutId")
    suspend fun updateWorkoutStatus(workoutId: String, status: String, startedAt: String?, completedAt: String?)

    // Exercises
    @Query("SELECT * FROM exercises WHERE muscle_group = :muscleGroup ORDER BY exercise_name ASC")
    suspend fun getExercisesByMuscle(muscleGroup: String): List<ExerciseEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertExercises(exercises: List<ExerciseEntity>)

    // Workout Logs (Transactional)
    @Query("SELECT * FROM workout_logs WHERE daily_workout_id = :workoutId ORDER BY exercise_id, set_number ASC")
    suspend fun getLogsForWorkout(workoutId: String): List<WorkoutLogEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertWorkoutLog(log: WorkoutLogEntity)

    @Transaction
    suspend fun logSetAtomic(log: WorkoutLogEntity) {
        upsertWorkoutLog(log)
        updateWorkoutStatus(log.dailyWorkoutId, "in_progress", log.loggedAt, null)
    }

    // Daily Moods (1 per day via UNIQUE mood_date)
    @Query("SELECT * FROM daily_moods WHERE mood_date = :date LIMIT 1")
    suspend fun getMoodForDate(date: String): DailyMoodEntity?

    @Query("SELECT * FROM daily_moods ORDER BY mood_date DESC LIMIT :limit")
    suspend fun getRecentMoods(limit: Int = 14): List<DailyMoodEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMood(mood: DailyMoodEntity)

    // Motivational Content & History
    @Query("SELECT * FROM motivational_content WHERE category = :category AND language = :language")
    suspend fun getMotivationByCategory(category: String, language: String = "en"): List<MotivationalContentEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMotivationalContent(items: List<MotivationalContentEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertMotivationHistory(entry: MotivationHistoryEntity)

    @Query("SELECT * FROM motivation_history ORDER BY displayed_at DESC LIMIT :limit")
    suspend fun getMotivationHistory(limit: Int = 30): List<MotivationHistoryEntity>

    @Query("UPDATE motivation_history SET saved_favourite = :favourite WHERE id = :id")
    suspend fun setMotivationFavourite(id: String, favourite: Boolean)

    // Reminders & Notification History
    @Query("SELECT * FROM workout_reminders WHERE is_enabled = 1 ORDER BY reminder_time ASC")
    suspend fun getEnabledReminders(): List<WorkoutReminderEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertReminders(reminders: List<WorkoutReminderEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertNotificationHistory(entry: NotificationHistoryEntity)

    @Query("SELECT * FROM notification_history ORDER BY scheduled_at DESC LIMIT :limit")
    suspend fun getNotificationHistory(limit: Int = 30): List<NotificationHistoryEntity>

    // Progress & Daily Activity
    @Query("SELECT * FROM fitness_progress ORDER BY recorded_date DESC LIMIT :limit")
    suspend fun getRecentProgress(limit: Int = 60): List<FitnessProgressEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertProgress(progress: FitnessProgressEntity)

    @Query("SELECT * FROM daily_activity WHERE activity_date = :date LIMIT 1")
    suspend fun getActivityForDate(date: String): DailyActivityEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertActivity(activity: DailyActivityEntity)

    // App Settings (never store API keys or secrets here)
    @Query("SELECT * FROM app_settings WHERE setting_key = :key LIMIT 1")
    suspend fun getSetting(key: String): AppSettingEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSetting(setting: AppSettingEntity)
}

@Database(
    entities = [
        UserProfileEntity::class,
        WorkoutProgramEntity::class,
        DailyWorkoutEntity::class,
        ExerciseEntity::class,
        WorkoutLogEntity::class,
        DailyMoodEntity::class,
        MotivationalContentEntity::class,
        MotivationHistoryEntity::class,
        WorkoutReminderEntity::class,
        NotificationHistoryEntity::class,
        FitnessProgressEntity::class,
        DailyActivityEntity::class,
        AppSettingEntity::class
    ],
    version = 2,
    exportSchema = true
)
abstract class BodyGarageDatabase : RoomDatabase() {
    abstract fun dao(): BodyGarageDao

    companion object {
        const val DB_NAME = "body_garage_local.db"

        /** Safe non-destructive migration v1 -> v2 adding motivation_history.source column and index. */
        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "ALTER TABLE motivation_history ADD COLUMN source TEXT NOT NULL DEFAULT 'offline_template'"
                )
                db.execSQL(
                    "CREATE INDEX IF NOT EXISTS index_motivation_history_source ON motivation_history(source)"
                )
            }
        }

        @Volatile
        private var INSTANCE: BodyGarageDatabase? = null

        fun getInstance(context: Context): BodyGarageDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    BodyGarageDatabase::class.java,
                    DB_NAME
                )
                    .addMigrations(MIGRATION_1_2)
                    .addCallback(object : Callback() {
                        override fun onOpen(db: SupportSQLiteDatabase) {
                            super.onOpen(db)
                            // Enforce foreign-key constraints on every SQLite connection
                            db.execSQL("PRAGMA foreign_keys = ON")
                        }
                    })
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
