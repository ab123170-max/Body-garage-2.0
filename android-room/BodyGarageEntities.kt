package com.bodygarage.app.data.local

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

/**
 * Canonical 13-table Android Room SQLite entities for Body Garage.
 * Mirrors Web IndexedDB (Dexie.js) schema 1:1 with strict foreign keys,
 * cascade rules, unique constraints, and query performance indexes.
 */

@Entity(
    tableName = "user_profiles",
    indices = [
        Index(value = ["updated_at"]),
        Index(value = ["fitness_goal"])
    ]
)
data class UserProfileEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "full_name") val fullName: String,
    val age: Int,
    val gender: String,
    val height: Double,
    @ColumnInfo(name = "current_weight") val currentWeight: Double,
    @ColumnInfo(name = "target_weight") val targetWeight: Double,
    @ColumnInfo(name = "fitness_goal") val fitnessGoal: String,
    @ColumnInfo(name = "experience_level") val experienceLevel: String,
    @ColumnInfo(name = "preferred_language") val preferredLanguage: String = "en",
    @ColumnInfo(name = "created_at") val createdAt: String,
    @ColumnInfo(name = "updated_at") val updatedAt: String
)

@Entity(
    tableName = "workout_programs",
    foreignKeys = [
        ForeignKey(
            entity = UserProfileEntity::class,
            parentColumns = ["id"],
            childColumns = ["user_id"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["user_id"]),
        Index(value = ["is_active"]),
        Index(value = ["program_category"])
    ]
)
data class WorkoutProgramEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "user_id") val userId: String,
    @ColumnInfo(name = "program_name") val programName: String,
    @ColumnInfo(name = "program_category") val programCategory: String,
    val description: String,
    val difficulty: String,
    @ColumnInfo(name = "duration_days") val durationDays: Int,
    @ColumnInfo(name = "is_active") val isActive: Boolean = false,
    @ColumnInfo(name = "created_at") val createdAt: String
)

@Entity(
    tableName = "daily_workouts",
    foreignKeys = [
        ForeignKey(
            entity = WorkoutProgramEntity::class,
            parentColumns = ["id"],
            childColumns = ["program_id"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["program_id"]),
        Index(value = ["workout_date"]),
        Index(value = ["status"]),
        Index(value = ["program_id", "workout_date", "muscle_group"], unique = true)
    ]
)
data class DailyWorkoutEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "program_id") val programId: String,
    @ColumnInfo(name = "workout_date") val workoutDate: String,
    @ColumnInfo(name = "muscle_group") val muscleGroup: String,
    @ColumnInfo(name = "scheduled_time") val scheduledTime: String,
    @ColumnInfo(name = "estimated_duration") val estimatedDuration: Int,
    val status: String = "scheduled",
    @ColumnInfo(name = "started_at") val startedAt: String? = null,
    @ColumnInfo(name = "completed_at") val completedAt: String? = null
)

@Entity(
    tableName = "exercises",
    indices = [
        Index(value = ["muscle_group"]),
        Index(value = ["equipment"]),
        Index(value = ["difficulty"])
    ]
)
data class ExerciseEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "exercise_name") val exerciseName: String,
    @ColumnInfo(name = "muscle_group") val muscleGroup: String,
    @ColumnInfo(name = "secondary_muscles") val secondaryMuscles: String = "[]",
    val equipment: String,
    val difficulty: String,
    val instructions: String,
    @ColumnInfo(name = "video_url") val videoUrl: String = "",
    @ColumnInfo(name = "calories_estimate") val caloriesEstimate: Double = 0.0
)

@Entity(
    tableName = "workout_logs",
    foreignKeys = [
        ForeignKey(
            entity = DailyWorkoutEntity::class,
            parentColumns = ["id"],
            childColumns = ["daily_workout_id"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = ExerciseEntity::class,
            parentColumns = ["id"],
            childColumns = ["exercise_id"],
            onDelete = ForeignKey.RESTRICT
        )
    ],
    indices = [
        Index(value = ["daily_workout_id"]),
        Index(value = ["exercise_id"]),
        Index(value = ["logged_at"])
    ]
)
data class WorkoutLogEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "daily_workout_id") val dailyWorkoutId: String,
    @ColumnInfo(name = "exercise_id") val exerciseId: String,
    @ColumnInfo(name = "set_number") val setNumber: Int,
    val weight: Double,
    val repetitions: Int,
    val completed: Boolean = false,
    @ColumnInfo(name = "rest_duration") val restDuration: Int = 0,
    @ColumnInfo(name = "logged_at") val loggedAt: String
)

@Entity(
    tableName = "daily_moods",
    indices = [
        Index(value = ["mood_date"], unique = true),
        Index(value = ["selected_mood"]),
        Index(value = ["created_at"])
    ]
)
data class DailyMoodEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "mood_date") val moodDate: String,
    @ColumnInfo(name = "selected_mood") val selectedMood: String,
    @ColumnInfo(name = "energy_level") val energyLevel: Int,
    @ColumnInfo(name = "motivation_level") val motivationLevel: Int,
    @ColumnInfo(name = "optional_note") val optionalNote: String = "",
    @ColumnInfo(name = "created_at") val createdAt: String
)

@Entity(
    tableName = "motivational_content",
    indices = [
        Index(value = ["content_type"]),
        Index(value = ["category"]),
        Index(value = ["language"])
    ]
)
data class MotivationalContentEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "content_type") val contentType: String,
    val category: String,
    val title: String,
    val quote: String,
    val poem: String = "",
    val slogan: String = "",
    val author: String = "",
    @ColumnInfo(name = "image_path") val imagePath: String = "",
    val language: String = "en",
    @ColumnInfo(name = "created_at") val createdAt: String
)

@Entity(
    tableName = "motivation_history",
    foreignKeys = [
        ForeignKey(
            entity = DailyMoodEntity::class,
            parentColumns = ["id"],
            childColumns = ["mood_id"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = MotivationalContentEntity::class,
            parentColumns = ["id"],
            childColumns = ["content_id"],
            onDelete = ForeignKey.SET_NULL
        )
    ],
    indices = [
        Index(value = ["mood_id"]),
        Index(value = ["content_id"]),
        Index(value = ["displayed_at"]),
        Index(value = ["saved_favourite"]),
        Index(value = ["source"])
    ]
)
data class MotivationHistoryEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "mood_id") val moodId: String,
    @ColumnInfo(name = "content_id") val contentId: String? = null,
    @ColumnInfo(name = "generated_message") val generatedMessage: String,
    @ColumnInfo(name = "displayed_at") val displayedAt: String,
    @ColumnInfo(name = "user_feedback") val userFeedback: String = "none",
    @ColumnInfo(name = "saved_favourite") val savedFavourite: Boolean = false,
    val source: String = "offline_template"
)

@Entity(
    tableName = "workout_reminders",
    foreignKeys = [
        ForeignKey(
            entity = DailyWorkoutEntity::class,
            parentColumns = ["id"],
            childColumns = ["workout_id"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["workout_id"]),
        Index(value = ["is_enabled"])
    ]
)
data class WorkoutReminderEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "workout_id") val workoutId: String,
    @ColumnInfo(name = "reminder_time") val reminderTime: String,
    @ColumnInfo(name = "reminder_type") val reminderType: String,
    @ColumnInfo(name = "is_enabled") val isEnabled: Boolean = true,
    @ColumnInfo(name = "notification_sound") val notificationSound: String = "chime",
    @ColumnInfo(name = "voice_enabled") val voiceEnabled: Boolean = false
)

@Entity(
    tableName = "notification_history",
    foreignKeys = [
        ForeignKey(
            entity = DailyWorkoutEntity::class,
            parentColumns = ["id"],
            childColumns = ["workout_id"],
            onDelete = ForeignKey.SET_NULL
        )
    ],
    indices = [
        Index(value = ["workout_id"]),
        Index(value = ["notification_status"]),
        Index(value = ["scheduled_at"])
    ]
)
data class NotificationHistoryEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "workout_id") val workoutId: String? = null,
    @ColumnInfo(name = "notification_type") val notificationType: String,
    val message: String,
    @ColumnInfo(name = "scheduled_at") val scheduledAt: String,
    @ColumnInfo(name = "delivered_at") val deliveredAt: String? = null,
    @ColumnInfo(name = "notification_status") val notificationStatus: String = "scheduled"
)

@Entity(
    tableName = "fitness_progress",
    indices = [
        Index(value = ["recorded_date"], unique = true),
        Index(value = ["body_weight"])
    ]
)
data class FitnessProgressEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "recorded_date") val recordedDate: String,
    @ColumnInfo(name = "body_weight") val bodyWeight: Double,
    @ColumnInfo(name = "body_fat_percentage") val bodyFatPercentage: Double? = null,
    @ColumnInfo(name = "muscle_mass") val muscleMass: Double? = null,
    @ColumnInfo(name = "workout_streak") val workoutStreak: Int = 0,
    @ColumnInfo(name = "calories_burned") val caloriesBurned: Int = 0
)

@Entity(
    tableName = "daily_activity",
    indices = [
        Index(value = ["activity_date"], unique = true)
    ]
)
data class DailyActivityEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "activity_date") val activityDate: String,
    val steps: Int = 0,
    val distance: Double = 0.0,
    @ColumnInfo(name = "active_minutes") val activeMinutes: Int = 0,
    @ColumnInfo(name = "calories_burned") val caloriesBurned: Int = 0,
    @ColumnInfo(name = "water_intake") val waterIntake: Double = 0.0
)

@Entity(
    tableName = "app_settings",
    indices = [
        Index(value = ["setting_key"], unique = true)
    ]
)
data class AppSettingEntity(
    @PrimaryKey val id: String,
    @ColumnInfo(name = "setting_key") val settingKey: String,
    @ColumnInfo(name = "setting_value") val settingValue: String,
    @ColumnInfo(name = "updated_at") val updatedAt: String
)
