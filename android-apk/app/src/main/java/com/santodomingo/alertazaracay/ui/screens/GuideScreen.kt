package com.santodomingo.alertazaracay.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.santodomingo.alertazaracay.data.ZaracayOfflineData
import com.santodomingo.alertazaracay.ui.theme.AlertRed
import com.santodomingo.alertazaracay.viewmodel.ZaracayUiState

@Composable
fun GuideScreen(
    uiState: ZaracayUiState,
    onToggleChecklist: (String) -> Unit,
) {
    val context = LocalContext.current
    val route = ZaracayOfflineData.computeSafeRoute(uiState.activeLocation, uiState.activeSeverity)

    val checklistItems = listOf(
        "docs" to "Cédulas y documentos en funda impermeable",
        "water" to "Agua potable y linterna con pilas cargadas",
        "flashlight" to "Batería externa (power bank) cargada al 100%",
        "power" to "Ubicación de caja de breakers (corte eléctrico)",
        "meds" to "Botiquín y medicación familiar esencial",
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Plan de Evacuación Offline", style = MaterialTheme.typography.titleLarge)
        Text(
            "Disponible 100% sin internet ni señal móvil.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        ElevatedCard(shape = RoundedCornerShape(18.dp)) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Pasos desde ${uiState.activeLocation.name}", style = MaterialTheme.typography.titleMedium)
                Text("1. Corta energía eléctrica y gas antes de salir.", style = MaterialTheme.typography.bodyMedium)
                if (route.shelter != null) {
                    Text("2. Sigue el trazado del mapa evitando socavones y zonas inundadas.", style = MaterialTheme.typography.bodyMedium)
                    Text("3. Dirígete a ${route.shelter.name} (${route.distanceM} m · ${route.walkMinutes} min a pie).", style = MaterialTheme.typography.bodyMedium)
                } else {
                    Text("No hay ruta candidata disponible. Consulta una ruta oficial.", style = MaterialTheme.typography.bodyMedium)
                }
                Text("4. Confirma tu llegada con familiares o brigadistas y espera aviso oficial del GAD.", style = MaterialTheme.typography.bodyMedium)
            }
        }

        Card(
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
        ) {
            Column(modifier = Modifier.padding(14.dp)) {
                Text("Mochila de Emergencia", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(6.dp))
                checklistItems.forEach { (key, label) ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Checkbox(
                            checked = uiState.checklistStates[key] == true,
                            onCheckedChange = { onToggleChecklist(key) },
                        )
                        Text(label, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }

        Button(
            onClick = {
                context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:911")))
            },
            colors = ButtonDefaults.buttonColors(containerColor = AlertRed),
            modifier = Modifier.fillMaxWidth().height(54.dp),
            shape = RoundedCornerShape(16.dp),
        ) {
            Icon(Icons.Rounded.Call, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text("Llamar al ECU 911 (Funciona sin internet)")
        }
    }
}
