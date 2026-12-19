package com.santodomingo.alertazaracay.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.santodomingo.alertazaracay.data.*
import com.santodomingo.alertazaracay.ui.theme.*
import com.santodomingo.alertazaracay.viewmodel.ZaracayUiState
import kotlin.math.roundToInt

@Composable
fun HomeScreen(
    uiState: ZaracayUiState,
    onSelectSector: (ZaracaySector) -> Unit,
    onOpenMap: () -> Unit,
) {
    val route = remember(uiState.activeLocation, uiState.activeSeverity) {
        ZaracayOfflineData.computeSafeRoute(uiState.activeLocation, uiState.activeSeverity)
    }

    val bannerBg = when (uiState.activeSeverity) {
        AlertSeverity.SAFE -> SafeGreenContainer
        AlertSeverity.PREVENTIVE -> WarnAmberContainer
        AlertSeverity.BRIDGES -> BridgeOrangeContainer
        AlertSeverity.EVACUATE -> AlertRedContainer
    }
    val bannerFg = when (uiState.activeSeverity) {
        AlertSeverity.SAFE -> SafeGreenOnContainer
        AlertSeverity.PREVENTIVE -> WarnAmberOnContainer
        AlertSeverity.BRIDGES -> BridgeOrangeOnContainer
        AlertSeverity.EVACUATE -> AlertRedOnContainer
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Section 1: Real Live Río Pove & Santo Domingo Weather Card
        Surface(
            color = bannerBg,
            shape = RoundedCornerShape(24.dp),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column {
                        Text("Estado actual · Río Pove", style = MaterialTheme.typography.labelMedium, color = bannerFg)
                        Text(
                            uiState.activeSeverity.label,
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold,
                            color = bannerFg,
                        )
                    }
                    Icon(Icons.Rounded.VerifiedUser, contentDescription = null, tint = bannerFg)
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    MetricPill("Nivel río", "+${uiState.liveRiverRiseM} m", bannerFg, Modifier.weight(1f))
                    MetricPill("Lluvia hoy", "${uiState.liveRain24hMm.roundToInt()} mm", bannerFg, Modifier.weight(1f))
                    MetricPill("Clima", "${uiState.liveTempC.roundToInt()}°C", bannerFg, Modifier.weight(1f))
                }
            }
        }

        // Section 2: Assigned Same-Bank Safe Point Card
        ElevatedCard(shape = RoundedCornerShape(24.dp), modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    "Tu punto seguro · Margen ${route.bankSide}",
                    style = MaterialTheme.typography.labelLarge,
                    color = SafeGreen,
                )
                Text(
                    route.shelter?.name ?: "Sin ruta candidata",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    if (route.shelter != null) "${route.walkMinutes} min a pie (${route.distanceM} m) · Sin cruzar el río" else "Consulta una ruta oficial.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Button(
                    onClick = onOpenMap,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                ) {
                    Icon(Icons.Rounded.Map, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Ver ruta en el mapa")
                }
            }
        }

        // Section 3: Barrio Zaracay Sector Switcher
        ElevatedCard(shape = RoundedCornerShape(24.dp), modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text("Tu sector en Barrio Zaracay", style = MaterialTheme.typography.titleSmall)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    ZaracayOfflineData.sectors.forEach { sector ->
                        FilterChip(
                            selected = sector.id == uiState.activeLocation.id,
                            onClick = { onSelectSector(sector) },
                            label = { Text(sector.name) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MetricPill(
    label: String,
    value: String,
    contentColor: androidx.compose.ui.graphics.Color,
    modifier: Modifier = Modifier,
) {
    Surface(
        color = androidx.compose.ui.graphics.Color.White.copy(alpha = 0.35f),
        shape = RoundedCornerShape(14.dp),
        modifier = modifier,
    ) {
        Column(modifier = Modifier.padding(10.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = contentColor)
            Text(value, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = contentColor)
        }
    }
}
