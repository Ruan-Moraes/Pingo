package expo.modules.livetimer

import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LiveTimerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LiveTimer")

    /**
     * Milliseconds since boot, including deep sleep. `performance.now()` stops while the phone sleeps,
     * which froze a running workout for as long as the screen was locked.
     */
    Function("elapsedRealtimeMs") {
      SystemClock.elapsedRealtime().toDouble()
    }

    /** Starts the foreground service, or updates it in place when it is already running. */
    Function("showOngoing") { payloadJson: String ->
      val context = appContext.reactContext ?: return@Function false
      LiveTimerService.show(context, payloadJson)
    }

    Function("hideOngoing") {
      val context = appContext.reactContext ?: return@Function Unit
      LiveTimerService.hide(context)
    }
  }
}
