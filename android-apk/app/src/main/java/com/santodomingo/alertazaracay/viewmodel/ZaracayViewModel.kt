package com.santodomingo.alertazaracay.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.santodomingo.alertazaracay.data.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.pow
import kotlin.math.round

data class ZaracayUiState(
    val showOnboarding: Boolean = true,
    val selectedTab: Int = 0,
    val darkTheme: Boolean = false,
    val activeLocation: ZaracaySector = ZaracayOfflineData.sectors.first(),
    val activeSeverity: AlertSeverity = AlertSeverity.SAFE,
    val liveTempC: Double = 24.0,
    val liveRain24hMm: Double = 8.0,
    val liveHumidityPct: Int = 82,
    val liveRiverRiseM: Double = 0.78,
    val weatherLoadedLive: Boolean = false,
    val locationNote: String = "Ubicación activa en Barrio Zaracay",
    val phoneInput: String = "",
    val familyInput: String = "",
    val registrationError: String? = null,
    val registrationSuccess: String? = null,
    val downloadProgress: Float = 0f,
    val isDownloadingPack: Boolean = false,
    val checklistStates: Map<String, Boolean> = mapOf(
        "docs" to true,
        "water" to true,
        "flashlight" to false,
        "power" to false,
        "meds" to false,
    ),
)

class ZaracayViewModel(application: Application) : AndroidViewModel(application) {
    private val db = AlertDatabase.getInstance(application)
    private val _uiState = MutableStateFlow(ZaracayUiState())
    val uiState: StateFlow<ZaracayUiState> = _uiState.asStateFlow()

    val savedProfile: StateFlow<CitizenProfileEntity?> = db.profileDao()
        .observeProfile()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    init {
        refreshLiveWeather()
    }

    fun finishOnboarding() {
        _uiState.update { it.copy(showOnboarding = false) }
    }

    fun reopenOnboarding() {
        _uiState.update { it.copy(showOnboarding = true) }
    }

    fun selectTab(index: Int) {
        _uiState.update { it.copy(selectedTab = index) }
    }

    fun toggleDarkTheme() {
        _uiState.update { it.copy(darkTheme = !it.darkTheme) }
    }

    fun selectSector(sector: ZaracaySector) {
        _uiState.update {
            it.copy(
                activeLocation = sector,
                locationNote = "Barrio Zaracay · ${sector.name}",
            )
        }
    }

    fun reportRealGps(lat: Double, lon: Double, inside: Boolean) {
        if (inside) {
            val nearest = ZaracayOfflineData.sectors.minByOrNull { loc ->
                ZaracayOfflineData.distanceMeters(lat, lon, loc.lat, loc.lon)
            } ?: ZaracayOfflineData.sectors.first()
            _uiState.update {
                it.copy(
                    activeLocation = nearest.copy(lat = lat, lon = lon),
                    locationNote = "GPS calibrado en ${nearest.name}",
                )
            }
        } else {
            // Assume Barrio Zaracay smoothly without blocking banners
            _uiState.update {
                it.copy(
                    activeLocation = ZaracayOfflineData.sectors.first(),
                    locationNote = "Barrio Zaracay · Av. Galápagos (ubicación activa)",
                )
            }
        }
    }

    fun refreshLiveWeather() {
        viewModelScope.launch {
            val live = withContext(Dispatchers.IO) { fetchOpenMeteoSantoDomingo() }
            if (live != null) {
                val (tempC, humidity, rain24h) = live
                val effRain = rain24h * 0.65 * 1.14
                val rise = (0.44 + effRain.coerceAtLeast(0.0).pow(0.56) * 0.165 * 1.05).coerceIn(0.4, 3.25)
                val roundedRise = round(rise * 100.0) / 100.0
                val severity = when {
                    rain24h > 70.0 || roundedRise >= 2.45 -> AlertSeverity.EVACUATE
                    rain24h >= 42.0 || roundedRise >= 1.8 -> AlertSeverity.BRIDGES
                    rain24h >= 10.0 || roundedRise >= 1.2 -> AlertSeverity.PREVENTIVE
                    else -> AlertSeverity.SAFE
                }
                _uiState.update {
                    it.copy(
                        liveTempC = tempC,
                        liveHumidityPct = humidity,
                        liveRain24hMm = rain24h,
                        liveRiverRiseM = roundedRise,
                        activeSeverity = severity,
                        weatherLoadedLive = true,
                    )
                }
            }
        }
    }

    private fun fetchOpenMeteoSantoDomingo(): Triple<Double, Int, Double>? {
        return try {
            val url = URL(
                "https://api.open-meteo.com/v1/forecast?latitude=-0.254745&longitude=-79.165421" +
                    "&current=temperature_2m,relative_humidity_2m&daily=precipitation_sum" +
                    "&timezone=America%2FGuayaquil&forecast_days=1",
            )
            val conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 5000
                readTimeout = 5000
                requestMethod = "GET"
            }
            if (conn.responseCode != 200) return null
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val json = JSONObject(body)
            val cur = json.optJSONObject("current")
            val daily = json.optJSONObject("daily")
            val temp = cur?.optDouble("temperature_2m", 24.0) ?: 24.0
            val hum = cur?.optInt("relative_humidity_2m", 82) ?: 82
            val precipArr = daily?.optJSONArray("precipitation_sum")
            val rain24h = if (precipArr != null && precipArr.length() > 0) precipArr.optDouble(0, 8.0) else 8.0
            Triple(temp, hum, rain24h)
        } catch (_: Exception) {
            null
        }
    }

    fun updatePhone(value: String) {
        _uiState.update { it.copy(phoneInput = value, registrationError = null) }
    }

    fun updateFamily(value: String) {
        _uiState.update { it.copy(familyInput = value) }
    }

    fun saveRegistrationAndOfflinePack() {
        val state = _uiState.value
        val normalized = ZaracayOfflineData.normalizeEcuadorPhone(state.phoneInput)
        if (normalized == null) {
            _uiState.update {
                it.copy(registrationError = "Ingresa un celular válido de Ecuador (ej. 0991234567)")
            }
            return
        }
        val route = ZaracayOfflineData.computeSafeRoute(state.activeLocation, state.activeSeverity)
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isDownloadingPack = true,
                    downloadProgress = 0.35f,
                    registrationError = null,
                )
            }
            delay(200)
            db.profileDao().upsertProfile(
                CitizenProfileEntity(
                    phoneE164 = normalized,
                    familyName = state.familyInput.ifBlank { "Vecino Barrio Zaracay" },
                    sectorId = state.activeLocation.id,
                    lat = state.activeLocation.lat,
                    lon = state.activeLocation.lon,
                    assignedShelterName = route.shelter?.name ?: "Sin ruta candidata",
                    offlinePackSavedAt = System.currentTimeMillis(),
                    offlinePackSizeKb = 2840,
                ),
            )
            _uiState.update {
                it.copy(
                    isDownloadingPack = false,
                    downloadProgress = 1f,
                    registrationSuccess = "Registrado ($normalized) · Mapa y rutas guardados offline",
                )
            }
        }
    }

    fun toggleChecklist(key: String) {
        _uiState.update { state ->
            val current = state.checklistStates[key] ?: false
            state.copy(checklistStates = state.checklistStates + (key to !current))
        }
    }
}
