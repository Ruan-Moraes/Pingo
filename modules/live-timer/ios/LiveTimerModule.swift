import ExpoModulesCore

/// iOS side of `LiveTimer`. The lock-screen surface is the Live Activity (`expo-widgets`), so only the
/// clock lives here.
public class LiveTimerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LiveTimer")

    /// Milliseconds on a monotonic clock that keeps counting while the device sleeps (`CLOCK_MONOTONIC`
    /// on Darwin; `CLOCK_UPTIME_RAW` and `performance.now()` stop during sleep). Immune to manual
    /// changes of the device time.
    Function("elapsedRealtimeMs") { () -> Double in
      Double(clock_gettime_nsec_np(CLOCK_MONOTONIC)) / 1_000_000.0
    }
  }
}
