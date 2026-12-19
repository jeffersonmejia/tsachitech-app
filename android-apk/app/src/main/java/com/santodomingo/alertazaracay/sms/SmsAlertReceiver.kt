package com.santodomingo.alertazaracay.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import com.santodomingo.alertazaracay.data.AlertDatabase
import com.santodomingo.alertazaracay.data.AlertHistoryEntity
import com.santodomingo.alertazaracay.data.AlertSeverity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Intercepts flood alert SMS messages received over cellular 2G/3G/4G voice network
 * even when the phone has ZERO mobile data or Wi-Fi.
 */
class SmsAlertReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isEmpty()) return

        val sender = messages.first().originatingAddress ?: "ALERTA-ZARACAY"
        val fullBody = messages.joinToString(separator = "") { it.messageBody.orEmpty() }.trim()
        val upper = fullBody.uppercase()

        val isZaracayAlert = upper.contains("RIO POVE") ||
            upper.contains("ALERTA ZARACAY") ||
            upper.contains("ZARACAY SEGURO") ||
            upper.contains("[PRUEBA]")

        if (!isZaracayAlert) return

        val severity = when {
            upper.contains("ALERTA ROJA") || upper.contains("EVACUE YA") -> AlertSeverity.EVACUATE
            upper.contains("ALERTA NARANJA") || upper.contains("NO CRUCE") -> AlertSeverity.BRIDGES
            upper.contains("ALERTA AMARILLA") -> AlertSeverity.PREVENTIVE
            else -> AlertSeverity.SAFE
        }
        val isTest = upper.contains("[PRUEBA]")

        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val db = AlertDatabase.getInstance(context)
                db.alertHistoryDao().insertAlert(
                    AlertHistoryEntity(
                        sender = sender,
                        severityCode = severity.code,
                        messageBody = fullBody,
                        receivedAtMillis = System.currentTimeMillis(),
                        isSimulated = isTest,
                        channel = "SMS_OFFLINE",
                    ),
                )
                NotificationHelper.showFloodAlertNotification(
                    context = context,
                    severity = severity,
                    message = fullBody,
                    isTest = isTest,
                )
            } finally {
                pendingResult.finish()
            }
        }
    }
}
