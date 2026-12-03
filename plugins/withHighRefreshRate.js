const { withMainActivity } = require('@expo/config-plugins');

/**
 * Expo config plugin to request the highest supported display refresh rate
 * (90Hz / 120Hz) on Android MainActivity without deprecated APIs.
 */
module.exports = function withHighRefreshRate(config) {
  return withMainActivity(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    if (contents.includes('preferredDisplayModeId')) {
      return modConfig;
    }

    const extraImports = [
      'import android.hardware.display.DisplayManager',
      'import android.os.Build',
      'import android.view.Display',
    ].filter((imp) => !contents.includes(imp));

    if (extraImports.length > 0) {
      contents = contents.replace(
        'import android.os.Bundle',
        `${extraImports.join('\n')}\nimport android.os.Bundle`,
      );
    }

    const snippet = `
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      val currentDisplay = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        display
      } else {
        getSystemService(DisplayManager::class.java)?.getDisplay(Display.DEFAULT_DISPLAY)
      }
      currentDisplay?.supportedModes?.maxByOrNull { it.refreshRate }?.let { bestMode ->
        val params = window.attributes
        params.preferredDisplayModeId = bestMode.modeId
        window.attributes = params
      }
    }`;

    contents = contents.replace(
      'super.onCreate(null)',
      `super.onCreate(null)${snippet}`,
    );
    contents = contents.replace(
      'super.onCreate(savedInstanceState)',
      `super.onCreate(savedInstanceState)${snippet}`,
    );

    modConfig.modResults.contents = contents;
    return modConfig;
  });
};
