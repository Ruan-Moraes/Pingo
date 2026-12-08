package expo.modules.livetimer

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import kotlin.math.ceil
import kotlin.math.floor

/**
 * Foreground service behind the "workout / focus in progress" notification.
 *
 * - Keeps the process alive while the user is in another app or the screen is off.
 * - Draws the countdown and the progress bar natively, once a second, from a list of timed segments sent
 *   by JS (the current step and the ones after it). Steps change on time even while the JS thread is
 *   paused in the background.
 */
class LiveTimerService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var payload: LivePayload? = null
  private var inForeground = false

  private val tick = object : Runnable {
    override fun run() {
      if (render()) {
        val now = System.currentTimeMillis()
        // Next whole second of the countdown, with a little slack so the label has already changed.
        handler.postDelayed(this, 1_000L - (now % 1_000L) + 15L)
      }
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val json = pendingJson ?: intent?.getStringExtra(EXTRA_PAYLOAD)
    pendingJson = null
    starting = false
    val parsed = json?.let { LivePayload.parseOrNull(it) }
    // startForeground must be called after startForegroundService, even when we stop right away.
    val first = parsed ?: payload
    if (first == null) {
      startInForeground(placeholder())
      shutdown()
      return START_NOT_STICKY
    }
    apply(first)
    if (pendingStop) {
      pendingStop = false
      shutdown()
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacks(tick)
    if (instance === this) instance = null
    super.onDestroy()
  }

  private fun apply(next: LivePayload) {
    payload = next
    ensureChannel(next)
    handler.removeCallbacks(tick)
    handler.post(tick)
  }

  /** Posts the current state. Returns whether another update is due (a countdown is still running). */
  private fun render(): Boolean {
    val p = payload ?: return false
    val now = System.currentTimeMillis()
    val (notification, live) = build(p, now)
    if (!inForeground) {
      startInForeground(notification)
    } else {
      notify(notification)
    }
    return live
  }

  private fun startInForeground(notification: Notification) {
    val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
    try {
      ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
      inForeground = true
    } catch (e: Exception) {
      Log.w(TAG, "Could not enter the foreground", e)
      stopSelf()
    }
  }

  @SuppressLint("MissingPermission")
  private fun notify(notification: Notification) {
    if (Build.VERSION.SDK_INT >= 33 &&
      ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) {
      return
    }
    try {
      NotificationManagerCompat.from(this).notify(NOTIFICATION_ID, notification)
    } catch (e: Exception) {
      Log.w(TAG, "Could not update the notification", e)
    }
  }

  private fun shutdown() {
    handler.removeCallbacks(tick)
    payload = null
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    inForeground = false
    stopSelf()
  }

  private fun build(p: LivePayload, now: Long): Pair<Notification, Boolean> {
    val segment = p.segments.lastOrNull { it.startAtMs <= now } ?: p.segments.firstOrNull()
    val finished = segment == null || (segment.endAtMs != null && now >= segment.endAtMs && segment === p.segments.last())

    val builder = baseBuilder(p)
    if (finished || segment == null) {
      builder
        .setContentTitle(p.finishedTitle ?: segment?.title ?: "")
        .setContentText(p.finishedText ?: "")
        .setProgress(0, 0, false)
        .setColor(segment?.color ?: p.color)
      return builder.build() to false
    }

    val clock = clockLabel(segment, now)
    val title = if (clock != null) "${segment.title} · $clock" else segment.title
    builder
      .setContentTitle(title)
      .setContentText(segment.text)
      .setColor(segment.color ?: p.color)
      .setStyle(NotificationCompat.BigTextStyle().bigText(segment.text))

    if (clock != null) builder.setShortCriticalText(clock)

    val progress = segment.fixedProgress ?: segment.progressAt(now)
    if (progress != null) {
      builder.setProgress(PROGRESS_MAX, (progress.coerceIn(0.0, 1.0) * PROGRESS_MAX).toInt(), false)
    }

    // A countdown or stopwatch keeps changing; a paused or gated state is static.
    val live = segment.clock != Clock.NONE
    return builder.build() to live
  }

  private fun baseBuilder(p: LivePayload): NotificationCompat.Builder =
    NotificationCompat.Builder(this, p.channelId)
      .setSmallIcon(smallIcon())
      .setSubText(p.subText)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setShowWhen(false)
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setRequestPromotedOngoing(true)
      .setContentIntent(openAppIntent())

  private fun clockLabel(segment: Segment, now: Long): String? = when (segment.clock) {
    Clock.DOWN -> segment.endAtMs?.let { formatClock(ceil((it - now).coerceAtLeast(0L) / 1000.0).toLong()) }
    Clock.UP -> formatClock(floor((now - segment.startAtMs).coerceAtLeast(0L) / 1000.0).toLong())
    Clock.NONE -> null
  }

  private fun placeholder(): Notification =
    NotificationCompat.Builder(this, ensureFallbackChannel())
      .setSmallIcon(smallIcon())
      .setSilent(true)
      .build()

  private fun ensureChannel(p: LivePayload) {
    if (Build.VERSION.SDK_INT < 26) return
    val manager = getSystemService(NotificationManager::class.java) ?: return
    if (manager.getNotificationChannel(p.channelId) != null) return
    val channel = NotificationChannel(p.channelId, p.channelName, NotificationManager.IMPORTANCE_LOW).apply {
      setSound(null, null)
      enableVibration(false)
      setShowBadge(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    manager.createNotificationChannel(channel)
  }

  private fun ensureFallbackChannel(): String {
    val id = FALLBACK_CHANNEL
    if (Build.VERSION.SDK_INT >= 26) {
      val manager = getSystemService(NotificationManager::class.java)
      if (manager?.getNotificationChannel(id) == null) {
        manager?.createNotificationChannel(NotificationChannel(id, "Timer", NotificationManager.IMPORTANCE_LOW))
      }
    }
    return id
  }

  @SuppressLint("DiscouragedApi")
  private fun smallIcon(): Int {
    val res = resources.getIdentifier("notification_icon", "drawable", packageName)
    return if (res != 0) res else applicationInfo.icon
  }

  /** Brings the app's task back to the front, on the screen the user left (the player or Focus). */
  private fun openAppIntent(): PendingIntent? {
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return null
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
    return PendingIntent.getActivity(
      this,
      0,
      launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  companion object {
    private const val TAG = "LiveTimerService"
    private const val EXTRA_PAYLOAD = "payload"
    private const val FALLBACK_CHANNEL = "workout-ongoing"
    const val NOTIFICATION_ID = 0x4C54
    private const val PROGRESS_MAX = 1_000

    @Volatile private var instance: LiveTimerService? = null
    @Volatile private var starting = false
    @Volatile private var pendingStop = false
    @Volatile private var pendingJson: String? = null

    fun show(context: Context, json: String): Boolean {
      val parsed = LivePayload.parseOrNull(json) ?: return false
      val running = instance
      if (running != null) {
        running.handler.post { running.apply(parsed) }
        return true
      }
      pendingStop = false
      if (starting) {
        pendingJson = json
        return true
      }
      return try {
        starting = true
        pendingJson = json
        ContextCompat.startForegroundService(context, Intent(context, LiveTimerService::class.java))
        true
      } catch (e: Exception) {
        // Android 12+ refuses to start a foreground service from the background.
        starting = false
        pendingJson = null
        Log.w(TAG, "Could not start the timer service", e)
        false
      }
    }

    fun hide(context: Context) {
      val running = instance
      if (running != null) {
        running.handler.post { running.shutdown() }
        return
      }
      if (starting) {
        // Stopping before startForeground() would crash the app: let onStartCommand stop it.
        pendingStop = true
        return
      }
      NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
    }

    internal fun formatClock(totalSeconds: Long): String {
      val h = totalSeconds / 3600
      val m = (totalSeconds % 3600) / 60
      val s = totalSeconds % 60
      return if (h > 0) String.format("%d:%02d:%02d", h, m, s) else String.format("%d:%02d", m, s)
    }
  }
}

internal enum class Clock { DOWN, UP, NONE }

internal data class Segment(
  val title: String,
  val text: String,
  /** Wall-clock epoch ms. */
  val startAtMs: Long,
  val endAtMs: Long?,
  val clock: Clock,
  /** Shown as-is (paused, waiting for confirmation); otherwise computed from start/end. */
  val fixedProgress: Double?,
  val color: Int?,
) {
  fun progressAt(now: Long): Double? {
    val end = endAtMs ?: return null
    val total = (end - startAtMs).coerceAtLeast(1L)
    return (now - startAtMs).toDouble() / total.toDouble()
  }
}

internal data class LivePayload(
  val channelId: String,
  val channelName: String,
  val subText: String?,
  val color: Int,
  val segments: List<Segment>,
  val finishedTitle: String?,
  val finishedText: String?,
) {
  companion object {
    fun parseOrNull(json: String): LivePayload? = try {
      parse(JSONObject(json))
    } catch (e: Exception) {
      Log.w("LiveTimerService", "Invalid payload", e)
      null
    }

    private fun JSONObject.optStringOrNull(key: String): String? =
      if (has(key) && !isNull(key)) getString(key) else null

    private fun JSONObject.optLongOrNull(key: String): Long? =
      if (has(key) && !isNull(key)) getDouble(key).toLong() else null

    private fun parseColor(hex: String?): Int? = try {
      hex?.let { Color.parseColor(it) }
    } catch (_: IllegalArgumentException) {
      null
    }

    private fun parse(o: JSONObject): LivePayload {
      val arr = o.getJSONArray("segments")
      val segments = (0 until arr.length()).map { i ->
        val s = arr.getJSONObject(i)
        Segment(
          title = s.getString("title"),
          text = s.optString("text", ""),
          startAtMs = s.getDouble("startAtMs").toLong(),
          endAtMs = s.optLongOrNull("endAtMs"),
          clock = when (s.optString("clock", "none")) {
            "down" -> Clock.DOWN
            "up" -> Clock.UP
            else -> Clock.NONE
          },
          fixedProgress = if (s.has("progress") && !s.isNull("progress")) s.getDouble("progress") else null,
          color = parseColor(s.optStringOrNull("colorHex")),
        )
      }
      return LivePayload(
        channelId = o.getString("channelId"),
        channelName = o.optString("channelName", "Timer"),
        subText = o.optStringOrNull("subText"),
        color = parseColor(o.optStringOrNull("colorHex")) ?: Color.parseColor("#0E7C9A"),
        segments = segments,
        finishedTitle = o.optStringOrNull("finishedTitle"),
        finishedText = o.optStringOrNull("finishedText"),
      )
    }
  }
}
