package tr.com.projearkadasim

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

object Notifications {
    const val LIVE_ID = 1702
    private const val EVENT_ID = 1701
    private const val LIVE_CHANNEL = "connection"
    private const val TEST_GROUP = "test"

    fun canPost(context: Context): Boolean {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(context,
                Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
        return NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        val channels = listOf(
            NotificationChannel("messages", "Mesajlar ve istekler", NotificationManager.IMPORTANCE_HIGH),
            NotificationChannel("projects", "Projeler ve davetler", NotificationManager.IMPORTANCE_DEFAULT),
            NotificationChannel("activity", "Takip ve hesap bildirimleri", NotificationManager.IMPORTANCE_DEFAULT),
            NotificationChannel(LIVE_CHANNEL, "Canlı bağlantı", NotificationManager.IMPORTANCE_LOW).apply {
                setSound(null, null)
                setShowBadge(false)
            },
        )
        manager.createNotificationChannels(channels)
    }

    fun enabled(context: Context, channel: String) = canPost(context) && (Build.VERSION.SDK_INT < 26 ||
        context.getSystemService(NotificationManager::class.java)?.getNotificationChannel(channel)?.importance !=
        NotificationManager.IMPORTANCE_NONE)

    private fun open(context: Context, path: String): PendingIntent {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(SiteConfig.HOME + path), context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        return PendingIntent.getActivity(context, 0, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    fun show(context: Context, event: Notice): Boolean {
        if (!enabled(context, event.channel)) return false
        val redacted = NotificationCompat.Builder(context, event.channel)
            .setSmallIcon(R.drawable.ic_notification).setContentTitle("ProBuddy")
            .setContentText("Yeni bildirimin var.").build()
        val icon = BitmapFactory.decodeResource(context.resources, R.drawable.splash_icon)
        val notification = NotificationCompat.Builder(context, event.channel)
            .setSmallIcon(R.drawable.ic_notification).setLargeIcon(icon)
            .setColor(ContextCompat.getColor(context, R.color.pen))
            .setContentTitle(event.title).setContentText(event.text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(event.text))
            .setContentIntent(open(context, event.path))
            .setAutoCancel(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(redacted).setTimeoutAfter(86_400_000L)
            .setCategory(if (event.channel == "messages") NotificationCompat.CATEGORY_MESSAGE else NotificationCompat.CATEGORY_SOCIAL)
            .setPriority(if (event.channel == "messages") NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .build()
        return try {
            NotificationManagerCompat.from(context).notify(event.group, EVENT_ID, notification)
            true
        } catch (_: SecurityException) { false }
    }

    fun test(context: Context): Boolean {
        val channel = listOf("activity","messages","projects").firstOrNull { enabled(context, it) } ?: return false
        return show(context, Notice("test", TEST_GROUP, channel, "Bildirimler çalışıyor",
            "Bu bir deneme bildirimi. Bildirim ayarlarını görmek için dokun.", "/bildirimler"))
    }

    fun cancel(context: Context, group: String) = NotificationManagerCompat.from(context).cancel(group, EVENT_ID)
    fun clear(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        manager.activeNotifications.filter { it.id == EVENT_ID || it.id == 1001 }
            .forEach { manager.cancel(it.tag, it.id) }
    }

    fun live(context: Context): Notification {
        val stop = PendingIntent.getService(context, 0,
            Intent(context, LiveService::class.java).setAction(LiveService.STOP), PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(context, LIVE_CHANNEL)
            .setSmallIcon(R.drawable.ic_notification).setContentTitle("Canlı bildirimler açık")
            .setContentText("ProBuddy mesaj ve davetlerini takip ediyor.")
            .setOngoing(true).setOnlyAlertOnce(true).setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW).setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(open(context, "/bildirimler"))
            .addAction(0, "Durdur", stop)
            .build()
    }
}
