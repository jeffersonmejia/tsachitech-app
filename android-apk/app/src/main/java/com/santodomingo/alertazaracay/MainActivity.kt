package com.santodomingo.alertazaracay

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.viewmodel.compose.viewModel
import com.santodomingo.alertazaracay.location.LocationHelper
import com.santodomingo.alertazaracay.sms.NotificationHelper
import com.santodomingo.alertazaracay.ui.screens.*
import com.santodomingo.alertazaracay.ui.theme.AlertaZaracayTheme
import com.santodomingo.alertazaracay.viewmodel.ZaracayViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        NotificationHelper.ensureChannels(this)
        setContent {
            val vm: ZaracayViewModel = viewModel()
            val uiState by vm.uiState.collectAsState()
            val savedProfile by vm.savedProfile.collectAsState()
            val context = LocalContext.current
            val locationHelper = remember { LocationHelper(context) }

            val permissionLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.RequestMultiplePermissions(),
            ) { granted ->
                val hasGps = granted[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                    granted[Manifest.permission.ACCESS_COARSE_LOCATION] == true
                if (hasGps) {
                    locationHelper.fetchCurrentLocation(
                        onResult = { vm.reportRealGps(it.point.lat, it.point.lon, it.insideZaracay) },
                        onError = { vm.reportRealGps(0.0, 0.0, false) },
                    )
                }
            }

            fun requestGpsNow() {
                val perms = buildList {
                    add(Manifest.permission.ACCESS_FINE_LOCATION)
                    add(Manifest.permission.ACCESS_COARSE_LOCATION)
                    add(Manifest.permission.RECEIVE_SMS)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        add(Manifest.permission.POST_NOTIFICATIONS)
                    }
                }.toTypedArray()
                permissionLauncher.launch(perms)
            }

            AlertaZaracayTheme(darkTheme = uiState.darkTheme) {
                if (uiState.showOnboarding) {
                    OnboardingScreen(onFinish = vm::finishOnboarding)
                } else {
                    Scaffold(
                        topBar = {
                            @OptIn(ExperimentalMaterial3Api::class)
                            TopAppBar(
                                title = {
                                    Column {
                                        Text("Alerta Zaracay", style = MaterialTheme.typography.titleMedium)
                                        Text(
                                            "Barrio Zaracay · Santo Domingo",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                },
                                actions = {
                                    IconButton(onClick = { vm.reopenOnboarding() }) {
                                        Icon(Icons.Rounded.Slideshow, contentDescription = "Ver presentación")
                                    }
                                    IconButton(onClick = { vm.toggleDarkTheme() }) {
                                        Icon(
                                            if (uiState.darkTheme) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                                            contentDescription = "Cambiar tema",
                                        )
                                    }
                                },
                            )
                        },
                        bottomBar = {
                            NavigationBar {
                                NavigationBarItem(
                                    selected = uiState.selectedTab == 0,
                                    onClick = { vm.selectTab(0) },
                                    icon = {
                                        Icon(
                                            if (uiState.selectedTab == 0) Icons.Rounded.Home else Icons.Outlined.Home,
                                            contentDescription = "Inicio",
                                        )
                                    },
                                    label = { Text("Inicio") },
                                )
                                NavigationBarItem(
                                    selected = uiState.selectedTab == 1,
                                    onClick = { vm.selectTab(1) },
                                    icon = {
                                        Icon(
                                            if (uiState.selectedTab == 1) Icons.Rounded.Map else Icons.Outlined.Map,
                                            contentDescription = "Mapa",
                                        )
                                    },
                                    label = { Text("Mapa") },
                                )
                                NavigationBarItem(
                                    selected = uiState.selectedTab == 2,
                                    onClick = { vm.selectTab(2) },
                                    icon = {
                                        Icon(
                                            if (uiState.selectedTab == 2) Icons.Rounded.Sms else Icons.Outlined.Sms,
                                            contentDescription = "Alertas",
                                        )
                                    },
                                    label = { Text("Alertas") },
                                )
                                NavigationBarItem(
                                    selected = uiState.selectedTab == 3,
                                    onClick = { vm.selectTab(3) },
                                    icon = {
                                        Icon(
                                            if (uiState.selectedTab == 3) Icons.Rounded.HealthAndSafety else Icons.Outlined.HealthAndSafety,
                                            contentDescription = "Guía",
                                        )
                                    },
                                    label = { Text("Guía") },
                                )
                            }
                        },
                    ) { innerPadding ->
                        Box(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
                            when (uiState.selectedTab) {
                                0 -> HomeScreen(
                                    uiState = uiState,
                                    onSelectSector = vm::selectSector,
                                    onOpenMap = { vm.selectTab(1) },
                                )
                                1 -> MapScreen(
                                    uiState = uiState,
                                    onRequestGps = ::requestGpsNow,
                                )
                                2 -> RegistrationScreen(
                                    uiState = uiState,
                                    savedProfile = savedProfile,
                                    onPhoneChange = vm::updatePhone,
                                    onFamilyChange = vm::updateFamily,
                                    onRequestGps = ::requestGpsNow,
                                    onSaveAndDownload = vm::saveRegistrationAndOfflinePack,
                                )
                                else -> GuideScreen(
                                    uiState = uiState,
                                    onToggleChecklist = vm::toggleChecklist,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
