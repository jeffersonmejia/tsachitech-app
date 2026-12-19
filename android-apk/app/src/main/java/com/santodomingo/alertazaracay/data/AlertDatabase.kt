package com.santodomingo.alertazaracay.data

import android.content.Context
import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "citizen_profile")
data class CitizenProfileEntity(
    @PrimaryKey val id: Int = 1,
    val phoneE164: String,
    val familyName: String,
    val sectorId: String,
    val lat: Double,
    val lon: Double,
    val assignedShelterName: String,
    val offlinePackSavedAt: Long,
    val offlinePackSizeKb: Int,
)

@Entity(tableName = "alert_history")
data class AlertHistoryEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val sender: String,
    val severityCode: String,
    val messageBody: String,
    val receivedAtMillis: Long,
    val isSimulated: Boolean,
    val channel: String, // "SMS_OFFLINE" or "TEST_SUITE"
)

@Dao
interface CitizenProfileDao {
    @Query("SELECT * FROM citizen_profile WHERE id = 1 LIMIT 1")
    fun observeProfile(): Flow<CitizenProfileEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertProfile(profile: CitizenProfileEntity)
}

@Dao
interface AlertHistoryDao {
    @Query("SELECT * FROM alert_history ORDER BY receivedAtMillis DESC LIMIT 40")
    fun observeAlerts(): Flow<List<AlertHistoryEntity>>

    @Insert
    suspend fun insertAlert(alert: AlertHistoryEntity)

    @Query("DELETE FROM alert_history WHERE isSimulated = 1")
    suspend fun clearSimulatedAlerts()
}

@Database(
    entities = [CitizenProfileEntity::class, AlertHistoryEntity::class],
    version = 1,
    exportSchema = false,
)
abstract class AlertDatabase : RoomDatabase() {
    abstract fun profileDao(): CitizenProfileDao
    abstract fun alertHistoryDao(): AlertHistoryDao

    companion object {
        @Volatile
        private var INSTANCE: AlertDatabase? = null

        fun getInstance(context: Context): AlertDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    AlertDatabase::class.java,
                    "alerta_zaracay_offline.db",
                ).build().also { INSTANCE = it }
            }
        }
    }
}
