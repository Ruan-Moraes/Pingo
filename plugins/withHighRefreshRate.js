/**
 * Asks Android for the display's highest refresh rate (90/120 Hz) at the current resolution.
 *
 * Many devices (Samsung adaptive, Pixel "Smooth display") keep apps at 60 Hz unless the window
 * requests a faster display mode. Reanimated animations run on the UI thread at whatever rate the
 * window gets, so this is what lets them reach 120 fps.
 *
 * Applied through a config plugin because `android/` is generated (Continuous Native Generation).
 */
const { withMainActivity } = require('expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');

const CODE = `    // Highest refresh rate at the current resolution (same size, so no mode switch flicker).
    run {
      val disp = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) display else @Suppress("DEPRECATION") windowManager.defaultDisplay
      disp?.let { d ->
        val cur = d.mode
        d.supportedModes
          .filter { it.physicalWidth == cur.physicalWidth && it.physicalHeight == cur.physicalHeight }
          .maxByOrNull { it.refreshRate }
          ?.let { best ->
            val attrs = window.attributes
            attrs.preferredDisplayModeId = best.modeId
            window.attributes = attrs
          }
      }
    }`;

module.exports = function withHighRefreshRate(config) {
  return withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== 'kt') {
      throw new Error('withHighRefreshRate: expected a Kotlin MainActivity');
    }
    const src = cfg.modResults.contents;
    if (!src.includes('import android.os.Build')) {
      cfg.modResults.contents = src.replace(/^package .*$/m, (m) => `${m}\n\nimport android.os.Build`);
    }
    cfg.modResults.contents = mergeContents({
      tag: 'hydrotempo-high-refresh-rate',
      src: cfg.modResults.contents,
      newSrc: CODE,
      anchor: /super\.onCreate\(/,
      offset: 1,
      comment: '//',
    }).contents;
    return cfg;
  });
};
