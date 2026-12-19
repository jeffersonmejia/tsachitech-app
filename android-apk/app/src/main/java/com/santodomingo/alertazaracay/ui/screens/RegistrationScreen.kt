package com.santodomingo.alertazaracay.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.santodomingo.alertazaracay.data.CitizenProfileEntity
import com.santodomingo.alertazaracay.data.ZaracayOfflineData
import com.santodomingo.alertazaracay.ui.theme.SafeGreenContainer
import com.santodomingo.alertazaracay.ui.theme.SafeGreenOnContainer
import com.santodomingo.alertazaracay.viewmodel.ZaracayUiState

@Composable
fun RegistrationScreen(
    uiState: ZaracayUiState,
    savedProfile: CitizenProfileEntity?,
    onPhoneChange: (String) -> Unit,
    onFamilyChange: (String) -> Unit,
    onRequestGps: () -> Unit,
    onSaveAndDownload: () -> Unit,
) {
    val route = ZaracayOfflineData.computeSafeRoute(uiState.activeLocation, uiState.activeSeverity)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Text("Pre-registro SMS sin internet", style = MaterialTheme.typography.titleLarge)
        Text(
            "Registra tu número para recibir alertas gratis por SMS (2G/3G/4G de voz, sin datos) y guarda el mapa de Zaracay en tu Android.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        OutlinedTextField(
            value = uiState.phoneInput,
            onValueChange = onPhoneChange,
            label = { Text("Celular Ecuador (ej. 0991234567)") },
            leadingIcon = { Icon(Icons.Rounded.Sms, contentDescription = null) },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
            isError = uiState.registrationError != null,
            supportingText = uiState.registrationError?.let { err -> { Text(err) } },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )

        OutlinedTextField(
            value = uiState.familyInput,
            onValueChange = onFamilyChange,
            label = { Text("Nombre o familia (ej. Familia Mejía)") },
            leadingIcon = { Icon(Icons.Rounded.Person, contentDescription = null) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )

        ElevatedCard(
            shape = RoundedCornerShape(18.dp),
            colors = CardDefaults.elevatedCardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Sector detectado", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(uiState.activeLocation.name, style = MaterialTheme.typography.titleMedium)
                        Text(
                            route.shelter?.let { "Refugio: ${it.name} (${route.walkMinutes} min a pie)" } ?: "Sin ruta candidata",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                    FilledTonalButton(onClick = onRequestGps) {
                        Icon(Icons.Rounded.MyLocation, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("GPS")
                    }
                }
            }
        }

        // Offline Download Mode card
        Card(
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Icon(Icons.Rounded.CloudDownload, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Column {
                        Text("Modo Descarga Offline", style = MaterialTheme.typography.titleMedium)
                        Text(
                            "Guarda zonas críticas, 3 puentes, 5 refugios y tu ruta en SQLite.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                if (uiState.isDownloadingPack) {
                    LinearProgressIndicator(
                        progress = { uiState.downloadProgress },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                Button(
                    onClick = onSaveAndDownload,
                    enabled = !uiState.isDownloadingPack,
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                    shape = RoundedCornerShape(14.dp),
                ) {
                    Icon(Icons.Rounded.DownloadDone, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text(if (uiState.isDownloadingPack) "Guardando paquete..." else "Registrar y descargar offline")
                }
            }
        }

        if (savedProfile != null || uiState.registrationSuccess != null) {
            Surface(
                color = SafeGreenContainer,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Icon(Icons.Rounded.Verified, contentDescription = null, tint = SafeGreenOnContainer)
                    Column {
                        Text(
                            uiState.registrationSuccess
                                ?: "Activo: ${savedProfile?.phoneE164} · Listo sin internet",
                            style = MaterialTheme.typography.labelLarge,
                            color = SafeGreenOnContainer,
                        )
                        Text(
                            "Refugio calculado: ${route.shelter?.name ?: "Sin ruta candidata"}",
                            style = MaterialTheme.typography.bodyMedium,
                            color = SafeGreenOnContainer,
                        )
                    }
                }
            }
        }
    }
}
