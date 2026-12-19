package com.santodomingo.alertazaracay.location

import android.annotation.SuppressLint
import android.content.Context
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.santodomingo.alertazaracay.data.GeoPoint
import com.santodomingo.alertazaracay.data.ZaracayOfflineData

data class GpsReading(
    val point: GeoPoint,
    val insideZaracay: Boolean,
)

class LocationHelper(context: Context) {
    private val client = LocationServices.getFusedLocationProviderClient(context)

    @SuppressLint("MissingPermission")
    fun fetchCurrentLocation(
        onResult: (GpsReading) -> Unit,
        onError: (String) -> Unit,
    ) {
        client.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, null)
            .addOnSuccessListener { location ->
                if (location != null) {
                    val geo = GeoPoint(location.latitude, location.longitude)
                    onResult(
                        GpsReading(
                            point = geo,
                            insideZaracay = ZaracayOfflineData.isInsideCorridor(geo.lat, geo.lon),
                        ),
                    )
                } else {
                    onError("No se obtuvo señal GPS. Puedes usar el Modo Prueba o tocar tu sector.")
                }
            }
            .addOnFailureListener {
                onError("GPS no disponible en este momento. Activa el Modo Prueba para simular.")
            }
    }
}
