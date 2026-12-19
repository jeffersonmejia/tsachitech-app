package com.santodomingo.alertazaracay.sms

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat
import com.santodomingo.alertazaracay.MainActivity
import com.santodomingo.alertazaracay.data.AlertSeverity

object NotificationHelper {
    private const val CHANNEL_EMERGENCY = "zaracay_emergency_sms"
    private const val CHANNEL_TEST = "zaracay_test_alerts"

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(NotificationManager::class.java)

        val alarmSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val audioAttr = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        val emergencyChannel = NotificationChannel(
            CHANNEL_EMERGENCY,
            "Alertas Críticas Río Pove (SMS)",
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = "Alertas de evacuación e inundación recibidas por SMS sin internet"
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 450, 200, 450, 200, 700)
            setSound(alarmSound, audioAttr)
            setBypassDnd(true)
        }

        val testChannel = NotificationChannel(
            CHANNEL_TEST,
            "Modo Prueba Alerta Zaracay",
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = "Notificaciones de prueba locales sin envío real"
            enableVibration(true)
        }

        manager.createNotificationChannel(emergencyChannel)
        manager.createNotificationChannel(testChannel)
    }

    fun showFloodAlertNotification(
        context: Context,
        severity: AlertSeverity,
        message: String,
        isTest: Boolean,
    ) {
        ensureChannels(context)
        val launchIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("alert_severity", severity.code)
            putExtra("alert_message", message)
            putExtra("is_test", isTest)
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            if (isTest) 202 else 101,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val channelId = if (isTest) CHANNEL_TEST else CHANNEL_EMERGENCY
        val title = if (isTest) {
            "PRUEBA · ${severity.label} (Río Pove)"
        } else {
            "${severity.label.uppercase()} · Río Pove"
        }

        val builder = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(title)
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)

        if (severity == AlertSeverity.EVACUATE) {
            builder.setFullScreenIntent(pendingIntent, true)
        }

        val manager = context.getSystemService(NotificationManager::class.java)
        manager.notify(if (isTest) 2001 else 1001, builder.build())

        vibrateAlert(context, urgent = severity == AlertSeverity.EVACUATE)
    }

    fun vibrateAlert(context: Context, urgent: Boolean) {
        val pattern = if (urgent) {
            longArrayOf(0, 400, 150, 400, 150, 650)
        } else {
            longArrayOf(0, 220, 120, 220)
        }
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            context.getSystemService(VibratorManager::class.java)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator?.vibrate(VibrationEffect.createWaveform(pattern, -1))
        }
    }
}
