package com.santodomingo.alertazaracay.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

private data class SlideSpec(
    val icon: ImageVector,
    val eyebrow: String,
    val title: String,
    val body: String,
)

@Composable
fun OnboardingScreen(onFinish: () -> Unit) {
    val slides = remember {
        listOf(
            SlideSpec(
                icon = Icons.Rounded.HealthAndSafety,
                eyebrow = "Barrio Zaracay · Santo Domingo",
                title = "Alerta Zaracay",
                body = "Monitoreo real del Río Pove y rutas seguras en cota alta pensadas para vecinos del Barrio Zaracay.",
            ),
            SlideSpec(
                icon = Icons.Rounded.DirectionsWalk,
                eyebrow = "Rutas en tu misma margen",
                title = "Puntos seguros sin cruzar el río",
                body = "Calculamos tu punto seguro más cercano en tierra firme, siempre alejándote del cauce del Río Pove.",
            ),
            SlideSpec(
                icon = Icons.Rounded.Sms,
                eyebrow = "Funciona sin internet",
                title = "Alertas por SMS tradicional",
                body = "Registra tu celular una sola vez para recibir avisos por señal celular incluso sin datos móviles ni Wi-Fi.",
            ),
        )
    }

    var page by remember { mutableIntStateOf(0) }
    val current = slides[page]

    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier.fillMaxSize().padding(24.dp),
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    "${page + 1} de ${slides.size}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                TextButton(onClick = onFinish) {
                    Text("Omitir")
                }
            }

            Column(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(96.dp)
                        .clip(RoundedCornerShape(28.dp))
                        .background(MaterialTheme.colorScheme.primaryContainer),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        current.icon,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(46.dp),
                    )
                }
                Text(
                    current.eyebrow.uppercase(),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    current.title,
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                )
                Text(
                    current.body,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                )
            }

            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    slides.indices.forEach { idx ->
                        Box(
                            modifier = Modifier
                                .height(8.dp)
                                .width(if (idx == page) 28.dp else 8.dp)
                                .clip(CircleShape)
                                .background(
                                    if (idx == page) MaterialTheme.colorScheme.primary
                                    else MaterialTheme.colorScheme.outlineVariant,
                                ),
                        )
                    }
                }
                Button(
                    onClick = {
                        if (page < slides.lastIndex) page++ else onFinish()
                    },
                    modifier = Modifier.fillMaxWidth().height(54.dp),
                    shape = RoundedCornerShape(16.dp),
                ) {
                    Text(if (page < slides.lastIndex) "Siguiente" else "Entrar a Alerta Zaracay")
                }
            }
        }
    }
}
