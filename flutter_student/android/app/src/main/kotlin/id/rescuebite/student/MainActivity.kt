package id.rescuebite.student

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        registerMidtransBrowser(flutterEngine)
        SessionStorage(this).register(flutterEngine.dartExecutor.binaryMessenger)
        val preferences = getSharedPreferences("rescuebite_catalog", MODE_PRIVATE)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "id.rescuebite.student/favorites")
            .setMethodCallHandler { call, result ->
                when (call.method) {
                    "load" -> result.success(preferences.getStringSet("offers", emptySet())?.toList().orEmpty())
                    "save" -> {
                        val ids = call.arguments as? List<*>
                        if (ids == null || ids.any { it !is String }) {
                            result.error("INVALID_FAVORITES", "Favorite IDs must be strings.", null)
                        } else {
                            preferences.edit().putStringSet("offers", ids.filterIsInstance<String>().toSet()).apply()
                            result.success(null)
                        }
                    }
                    else -> result.notImplemented()
                }
            }
    }

    private fun registerMidtransBrowser(flutterEngine: FlutterEngine) {
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "id.rescuebite.student/midtrans")
            .setMethodCallHandler { call, result ->
                if (call.method != "open") {
                    result.notImplemented()
                    return@setMethodCallHandler
                }
                val url = (call.arguments as? String)?.let(Uri::parse)
                if (url == null || url.scheme != "https" || url.host != "app.sandbox.midtrans.com" ||
                    (url.port != -1 && url.port != 443) || url.userInfo != null ||
                    url.path?.startsWith("/snap/") != true
                ) {
                    result.error("INVALID_MIDTRANS_URL", "Invalid Midtrans Sandbox URL.", null)
                    return@setMethodCallHandler
                }
                val intent = Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE)
                try {
                    startActivity(intent)
                    result.success(null)
                } catch (_: ActivityNotFoundException) {
                    result.error("BROWSER_UNAVAILABLE", "No browser can open the checkout.", null)
                } catch (_: SecurityException) {
                    result.error("BROWSER_UNAVAILABLE", "Access to the browser was refused.", null)
                }
            }
    }
}
