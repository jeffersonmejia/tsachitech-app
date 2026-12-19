package com.santodomingo.alertazaracay.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

private val LightColors = lightColorScheme(
    primary = CivilBluePrimary,
    onPrimary = CivilBlueOnPrimary,
    primaryContainer = CivilBluePrimaryContainer,
    onPrimaryContainer = CivilBlueOnPrimaryContainer,
    secondary = RiverTealSecondary,
    onSecondary = RiverTealOnSecondary,
    secondaryContainer = RiverTealContainer,
    onSecondaryContainer = RiverTealOnContainer,
    error = AlertRed,
    onError = CivilBlueOnPrimary,
    errorContainer = AlertRedContainer,
    onErrorContainer = AlertRedOnContainer,
    background = LightSurface,
    onBackground = LightOnSurface,
    surface = LightSurface,
    onSurface = LightOnSurface,
    surfaceVariant = LightSurfaceContainer,
    onSurfaceVariant = LightOnSurfaceVariant,
    surfaceContainerLow = LightSurfaceContainerLow,
    surfaceContainer = LightSurfaceContainer,
    surfaceContainerHigh = LightSurfaceContainerHigh,
    outlineVariant = LightOutlineVariant,
)

private val DarkColors = darkColorScheme(
    primary = DarkPrimary,
    onPrimary = DarkOnPrimary,
    primaryContainer = DarkPrimaryContainer,
    onPrimaryContainer = DarkOnPrimaryContainer,
    secondary = RiverTealContainer,
    onSecondary = RiverTealOnContainer,
    error = AlertRedContainer,
    onError = AlertRedOnContainer,
    errorContainer = AlertRed,
    onErrorContainer = AlertRedContainer,
    background = DarkSurface,
    onBackground = DarkOnSurface,
    surface = DarkSurface,
    onSurface = DarkOnSurface,
    surfaceVariant = DarkSurfaceContainer,
    onSurfaceVariant = DarkOnSurfaceVariant,
    surfaceContainerLow = DarkSurfaceContainerLow,
    surfaceContainer = DarkSurfaceContainer,
    surfaceContainerHigh = DarkSurfaceContainerHigh,
    outlineVariant = DarkOutlineVariant,
)

@Composable
fun AlertaZaracayTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val colorScheme = if (darkTheme) DarkColors else LightColors
    MaterialTheme(
        colorScheme = colorScheme,
        typography = AlertaTypography,
        content = content,
    )
}
