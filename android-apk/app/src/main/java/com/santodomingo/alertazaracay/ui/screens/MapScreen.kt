package com.santodomingo.alertazaracay.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.santodomingo.alertazaracay.data.*
import com.santodomingo.alertazaracay.ui.theme.*
import com.santodomingo.alertazaracay.viewmodel.ZaracayUiState

@Composable
fun MapScreen(
    uiState: ZaracayUiState,
    onRequestGps: () -> Unit,
) {
    val route = remember(uiState.activeLocation, uiState.activeSeverity) {
        ZaracayOfflineData.computeSafeRoute(uiState.activeLocation, uiState.activeSeverity)
    }

    val severityContainer = when (uiState.activeSeverity) {
        AlertSeverity.SAFE -> SafeGreenContainer
        AlertSeverity.PREVENTIVE -> WarnAmberContainer
        AlertSeverity.BRIDGES -> BridgeOrangeContainer
        AlertSeverity.EVACUATE -> AlertRedContainer
    }
    val severityOnContainer = when (uiState.activeSeverity) {
        AlertSeverity.SAFE -> SafeGreenOnContainer
        AlertSeverity.PREVENTIVE -> WarnAmberOnContainer
        AlertSeverity.BRIDGES -> BridgeOrangeOnContainer
        AlertSeverity.EVACUATE -> AlertRedOnContainer
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Card(
            modifier = Modifier.fillMaxWidth().weight(1f),
            shape = RoundedCornerShape(24.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
        ) {
            Box(modifier = Modifier.fillMaxSize()) {
                Canvas(modifier = Modifier.fillMaxSize().padding(18.dp)) {
                    fun toCanvas(lat: Double, lon: Double): Offset {
                        val nx = ((lon - ZaracayOfflineData.LON_MIN) / (ZaracayOfflineData.LON_MAX - ZaracayOfflineData.LON_MIN)).toFloat()
                        val ny = (1.0 - (lat - ZaracayOfflineData.LAT_MIN) / (ZaracayOfflineData.LAT_MAX - ZaracayOfflineData.LAT_MIN)).toFloat()
                        return Offset(nx * size.width, ny * size.height)
                    }

                    val floodWidth = when (uiState.activeSeverity) {
                        AlertSeverity.SAFE -> 14f
                        AlertSeverity.PREVENTIVE -> 28f
                        AlertSeverity.BRIDGES -> 44f
                        AlertSeverity.EVACUATE -> 64f
                    }
                    val floodColor = when (uiState.activeSeverity) {
                        AlertSeverity.SAFE -> Color(0x280E7490)
                        AlertSeverity.PREVENTIVE -> Color(0x3CD97706)
                        AlertSeverity.BRIDGES -> Color(0x48EA580C)
                        AlertSeverity.EVACUATE -> Color(0x55DC2626)
                    }

                    val riverPath = Path()
                    ZaracayOfflineData.rioPoveWaypoints.forEachIndexed { idx, pt ->
                        val p = toCanvas(pt.lat, pt.lon)
                        if (idx == 0) riverPath.moveTo(p.x, p.y) else riverPath.lineTo(p.x, p.y)
                    }

                    drawPath(
                        path = riverPath,
                        color = floodColor,
                        style = Stroke(width = floodWidth, cap = StrokeCap.Round),
                    )
                    drawPath(
                        path = riverPath,
                        color = Color(0xFF0284C7),
                        style = Stroke(width = 9f, cap = StrokeCap.Round),
                    )

                    val routePath = Path()
                    route.waypoints.forEachIndexed { idx, pt ->
                        val p = toCanvas(pt.lat, pt.lon)
                        if (idx == 0) routePath.moveTo(p.x, p.y) else routePath.lineTo(p.x, p.y)
                    }
                    drawPath(
                        path = routePath,
                        color = SafeGreen,
                        style = Stroke(
                            width = 9f,
                            cap = StrokeCap.Round,
                            pathEffect = PathEffect.dashPathEffect(floatArrayOf(18f, 12f)),
                        ),
                    )

                    ZaracayOfflineData.bridges.forEach { bridge ->
                        val pos = toCanvas(bridge.lat, bridge.lon)
                        val closed = uiState.activeSeverity.ordinal >= bridge.closedAtSeverity.ordinal
                        drawCircle(
                            color = if (closed) AlertRed else Color(0xFF475569),
                            radius = 11f,
                            center = pos,
                        )
                    }

                    ZaracayOfflineData.shelters.forEach { shelter ->
                        val pos = toCanvas(shelter.lat, shelter.lon)
                        val isTarget = shelter.id == route.shelter.id
                        drawCircle(
                            color = if (isTarget) SafeGreen else Color(0xFF0F766E),
                            radius = if (isTarget) 15f else 9f,
                            center = pos,
                        )
                    }

                    val userPos = toCanvas(uiState.activeLocation.lat, uiState.activeLocation.lon)
                    drawCircle(color = Color(0x33155EEF), radius = 24f, center = userPos)
                    drawCircle(color = Color.White, radius = 12f, center = userPos)
                    drawCircle(color = CivilBluePrimary, radius = 8.5f, center = userPos)
                }

                Surface(
                    modifier = Modifier.align(Alignment.TopStart).padding(12.dp),
                    color = severityContainer,
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            Icons.Rounded.VerifiedUser,
                            contentDescription = null,
                            tint = severityOnContainer,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            "${uiState.activeSeverity.label} · +${uiState.liveRiverRiseM} m",
                            style = MaterialTheme.typography.labelLarge,
                            color = severityOnContainer,
                        )
                    }
                }

                FloatingActionButton(
                    onClick = onRequestGps,
                    modifier = Modifier.align(Alignment.BottomEnd).padding(14.dp),
                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                ) {
                    Icon(Icons.Rounded.MyLocation, contentDescription = "Centrar ubicación en Barrio Zaracay")
                }
            }
        }

        ElevatedCard(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.elevatedCardColors(
                containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
            ),
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        route.shelter.name,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(
                        "${route.walkMinutes} min",
                        style = MaterialTheme.typography.labelLarge,
                        color = SafeGreen,
                    )
                }
                Text(
                    "Salida por ${route.exitStreet} (${route.distanceM} m · Margen ${route.bankSide}, sin cruzar el río).",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}
