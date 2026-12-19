package com.santodomingo.alertazaracay.data

import kotlin.math.*

enum class AlertSeverity(
    val code: String,
    val label: String,
    val riverRiseM: Double,
    val rain24hMm: Int,
) {
    SAFE("VERDE", "Cauce Estable", 0.78, 8),
    PREVENTIVE("AMARILLA", "Vigilancia", 1.35, 24),
    BRIDGES("NARANJA", "Alerta Preventiva", 1.95, 48),
    EVACUATE("ROJA", "Evacuación", 2.85, 82),
}

data class GeoPoint(val lat: Double, val lon: Double)

data class ShelterItem(
    val id: String,
    val name: String,
    val address: String,
    val capacity: String,
    val lat: Double,
    val lon: Double,
    val elevationM: Int,
)

data class BridgeItem(
    val id: String,
    val name: String,
    val lat: Double,
    val lon: Double,
    val closedAtSeverity: AlertSeverity,
)

data class ZaracaySector(
    val id: String,
    val name: String,
    val sector: String,
    val lat: Double,
    val lon: Double,
    val elevationM: Int,
    val riskTier: Int,
    val primaryExitStreet: String,
    val criticalBridge: String,
)

data class RouteComputation(
    val shelter: ShelterItem,
    val distanceM: Int,
    val walkMinutes: Int,
    val exitStreet: String,
    val bankSide: String,
    val avoidedBridge: String?,
    val waypoints: List<GeoPoint>,
)

object ZaracayOfflineData {
    const val LAT_MIN = -0.258178
    const val LAT_MAX = -0.251311
    const val LON_MIN = -79.170227
    const val LON_MAX = -79.160614

    val rioPoveWaypoints = listOf(
        GeoPoint(-0.253511, -79.160614),
        GeoPoint(-0.253688, -79.161268),
        GeoPoint(-0.253725, -79.161751),
        GeoPoint(-0.253892, -79.162717),
        GeoPoint(-0.254621, -79.163682),
        GeoPoint(-0.254975, -79.164648),
        GeoPoint(-0.255362, -79.165131),
        GeoPoint(-0.255732, -79.166579),
        GeoPoint(-0.256005, -79.168028),
        GeoPoint(-0.256268, -79.168993),
        GeoPoint(-0.256540, -79.170227),
    )

    val shelters = listOf(
        ShelterItem(
            id = "cancha_zaracay_sur",
            name = "Zona Alta 6 de Noviembre (Zaracay Sur)",
            address = "Calle 6 de Noviembre y Av. La Lorena (margen sur alto)",
            capacity = "280 personas",
            lat = -0.25762,
            lon = -79.16615,
            elevationM = 556,
        ),
        ShelterItem(
            id = "marista_pio_xii",
            name = "U.E. Marista Pío XII",
            address = "Av. La Lorena y 6 de Noviembre (cota alta sur)",
            capacity = "420 personas",
            lat = -0.25701,
            lon = -79.16235,
            elevationM = 561,
        ),
        ShelterItem(
            id = "secap",
            name = "SECAP Santo Domingo",
            address = "Av. Abraham Calazacón (cota alta noreste)",
            capacity = "350 personas",
            lat = -0.25266,
            lon = -79.16106,
            elevationM = 564,
        ),
        ShelterItem(
            id = "julio_moreno",
            name = "I.T.S. Julio Moreno Espinosa",
            address = "Calle Río Blanco, terraza norte",
            capacity = "300 personas",
            lat = -0.25345,
            lon = -79.16365,
            elevationM = 560,
        ),
        ShelterItem(
            id = "parque_zaracay",
            name = "Parque Zaracay",
            address = "Av. Quito y Av. de los Tsáchilas (margen norte alto)",
            capacity = "Zona abierta alta",
            lat = -0.25445,
            lon = -79.16881,
            elevationM = 562,
        ),
        ShelterItem(
            id = "gad_municipal",
            name = "Plaza Cívica GAD Municipal",
            address = "Av. Quito y Av. Río Toachi, terraza norte elevada",
            capacity = "Punto de coordinación",
            lat = -0.25412,
            lon = -79.16592,
            elevationM = 560,
        ),
    )

    val bridges = listOf(
        BridgeItem("puente_galapagos", "Puente Av. Galápagos", -0.25608, -79.16756, AlertSeverity.BRIDGES),
        BridgeItem("puente_rio_toachi", "Puente Av. Río Toachi", -0.25532, -79.16522, AlertSeverity.EVACUATE),
        BridgeItem("puente_calazacon", "Puente Av. Calazacón", -0.25360, -79.16115, AlertSeverity.EVACUATE),
    )

    val sectors = listOf(
        ZaracaySector(
            id = "ribera_galapagos",
            name = "Ribera Av. Galápagos",
            sector = "Av. Galápagos y C. Luis A. Valencia (Margen Sur)",
            lat = -0.25645,
            lon = -79.16665,
            elevationM = 547,
            riskTier = 1,
            primaryExitStreet = "C. Luis Alberto Valencia hacia 6 de Noviembre",
            criticalBridge = "Puente Av. Galápagos",
        ),
        ZaracaySector(
            id = "puente_toachi",
            name = "Sector Av. Río Toachi Sur",
            sector = "Av. Río Toachi y C. Luis A. Valencia (Margen Sur)",
            lat = -0.25615,
            lon = -79.16485,
            elevationM = 550,
            riskTier = 1,
            primaryExitStreet = "Av. Río Toachi hacia el sur (Av. La Lorena)",
            criticalBridge = "Puente Av. Río Toachi",
        ),
        ZaracaySector(
            id = "chiguilpe",
            name = "Calle Chigüilpe Sur",
            sector = "Calle Chigüilpe y Juan B. Eguez (Margen Sur)",
            lat = -0.25665,
            lon = -79.16745,
            elevationM = 548,
            riskTier = 1,
            primaryExitStreet = "C. Chigüilpe hacia 6 de Noviembre (sur)",
            criticalBridge = "Puente Av. Galápagos",
        ),
        ZaracaySector(
            id = "terraza_rio_blanco",
            name = "Terraza Norte Río Blanco",
            sector = "Calle Río Blanco (Margen Norte)",
            lat = -0.25375,
            lon = -79.16420,
            elevationM = 557,
            riskTier = 2,
            primaryExitStreet = "Calle Río Blanco hacia cota alta norte",
            criticalBridge = "Puente Av. Calazacón",
        ),
        ZaracaySector(
            id = "parque_zaracay_alto",
            name = "Parque Zaracay",
            sector = "Av. Quito y Av. Tsáchilas (Margen Norte)",
            lat = -0.25445,
            lon = -79.16860,
            elevationM = 562,
            riskTier = 3,
            primaryExitStreet = "Av. Quito hacia zona alta",
            criticalBridge = "Puente Av. Galápagos",
        ),
    )

    fun riverCenterLatAtLon(lon: Double): Double {
        val first = rioPoveWaypoints.first()
        val last = rioPoveWaypoints.last()
        if (lon >= first.lon) return first.lat
        if (lon <= last.lon) return last.lat
        for (i in 0 until rioPoveWaypoints.size - 1) {
            val p1 = rioPoveWaypoints[i]
            val p2 = rioPoveWaypoints[i + 1]
            if (lon <= p1.lon && lon >= p2.lon) {
                val span = p2.lon - p1.lon
                val t = if (span == 0.0) 0.0 else (lon - p1.lon) / span
                return p1.lat + t * (p2.lat - p1.lat)
            }
        }
        return last.lat
    }

    fun riverBankSide(lat: Double, lon: Double): String {
        return if (lat >= riverCenterLatAtLon(lon)) "norte" else "sur"
    }

    fun isInsideCorridor(lat: Double, lon: Double): Boolean {
        return lat in LAT_MIN..LAT_MAX && lon in LON_MIN..LON_MAX
    }

    fun distanceMeters(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Int {
        val r = 6371000.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2).pow(2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLon / 2).pow(2)
        return (2 * r * atan2(sqrt(a), sqrt(1 - a))).roundToInt()
    }

    fun computeSafeRoute(point: ZaracaySector, severity: AlertSeverity): RouteComputation {
        val bankSide = riverBankSide(point.lat, point.lon)
        val sameBank = shelters.filter { riverBankSide(it.lat, it.lon) == bankSide }
        val candidates = if (sameBank.isNotEmpty()) sameBank else shelters

        val preferred = candidates.minByOrNull {
            distanceMeters(point.lat, point.lon, it.lat, it.lon)
        } ?: candidates.first()

        val dist = max(95, (distanceMeters(point.lat, point.lon, preferred.lat, preferred.lon) * 1.15).roundToInt())
        val walkMin = max(2, ceil(dist / 72.0).toInt())

        val midLon = (point.lon + preferred.lon) / 2.0
        val riverAtMid = riverCenterLatAtLon(midLon)
        val rawMidLat = (point.lat + preferred.lat) / 2.0
        val safeMargin = 0.00055
        val midLat = if (bankSide == "sur") {
            min(rawMidLat - 0.00025, riverAtMid - safeMargin)
        } else {
            max(rawMidLat + 0.00025, riverAtMid + safeMargin)
        }.coerceIn(LAT_MIN + 0.00018, LAT_MAX - 0.00018)

        val avoided = if (severity.ordinal >= AlertSeverity.BRIDGES.ordinal) point.criticalBridge else null

        return RouteComputation(
            shelter = preferred,
            distanceM = dist,
            walkMinutes = walkMin,
            exitStreet = point.primaryExitStreet,
            bankSide = bankSide,
            avoidedBridge = avoided,
            waypoints = listOf(
                GeoPoint(point.lat, point.lon),
                GeoPoint(midLat, midLon),
                GeoPoint(preferred.lat, preferred.lon),
            ),
        )
    }

    fun normalizeGsm7(input: String): String {
        val map = mapOf(
            'á' to 'a', 'é' to 'e', 'í' to 'i', 'ó' to 'o', 'ú' to 'u',
            'Á' to 'A', 'É' to 'E', 'Í' to 'I', 'Ó' to 'O', 'Ú' to 'U',
            'ñ' to 'n', 'Ñ' to 'N', 'ü' to 'u', 'Ü' to 'U',
        )
        return input.map { map[it] ?: it }.joinToString("").take(160)
    }

    fun normalizeEcuadorPhone(raw: String): String? {
        val digits = raw.filter { it.isDigit() }
        return when {
            digits.length == 10 && digits.startsWith("09") -> "+593${digits.substring(1)}"
            digits.length == 12 && digits.startsWith("5939") -> "+$digits"
            digits.length == 9 && digits.startsWith("9") -> "+593$digits"
            else -> null
        }
    }
}
