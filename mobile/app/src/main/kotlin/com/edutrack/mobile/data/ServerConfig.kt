package com.edutrack.mobile.data

import android.content.Context
import android.net.Uri
import java.net.URI
import java.security.MessageDigest

/**
 * Static secret key configuration for unlocking private URL settings.
 */
object PrivateAccessConfig {
    const val SECRET_KEY: String = "EduTrack2026_BSCS-3D"

    /**
     * Performs a constant-time exact comparison against the static secret key.
     */
    fun verifySecretKey(input: String): Boolean {
        if (input.isEmpty()) return false
        val providedBytes = input.toByteArray(Charsets.UTF_8)
        val expectedBytes = SECRET_KEY.toByteArray(Charsets.UTF_8)
        return MessageDigest.isEqual(providedBytes, expectedBytes)
    }
}

enum class EduTrackServerPreset(
    val displayName: String,
    val url: String
) {
    PRIMARY(
        displayName = "Primary Campus",
        url = "https://192.168.1.61:3001/"
    ),
    LOCAL_NETWORK(
        displayName = "edutrack.local",
        url = "https://edutrack.local/"
    ),
    EMULATOR_LOCAL(
        displayName = "Emulator Local",
        url = "https://10.0.2.2:3001/"
    );

    companion object {
        const val DEFAULT_URL: String = "https://192.168.1.61:3001/"
    }
}

sealed interface UrlValidationResult {
    data class Valid(val normalizedUrl: String) : UrlValidationResult
    data class Invalid(val message: String) : UrlValidationResult
}

object EduTrackUrlValidator {
    private val DISALLOWED_PREFIXES = listOf(
        "javascript:",
        "file:",
        "content:",
        "data:",
        "intent:",
        "ftp:",
        "ftps:",
        "mailto:",
        "tel:",
        "sms:",
        "about:",
        "blob:"
    )

    fun validateAndNormalize(rawInput: String): UrlValidationResult {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty()) {
            return UrlValidationResult.Invalid("Please enter a server URL.")
        }
        if (trimmed.any { it.isWhitespace() }) {
            return UrlValidationResult.Invalid("URL cannot contain spaces.")
        }

        val lower = trimmed.lowercase()
        if (DISALLOWED_PREFIXES.any { lower.startsWith(it) }) {
            return UrlValidationResult.Invalid("Only http:// and https:// URLs are allowed.")
        }

        val candidate = if (trimmed.contains("://")) {
            val scheme = trimmed.substringBefore("://").lowercase()
            if (scheme != "http" && scheme != "https") {
                return UrlValidationResult.Invalid("Only http:// and https:// URLs are allowed.")
            }
            trimmed
        } else {
            "https://$trimmed"
        }

        val uri = try {
            URI(candidate)
        } catch (_: Exception) {
            return UrlValidationResult.Invalid("Please enter a valid URL (e.g. https://192.168.1.61:3001/).")
        }

        val scheme = uri.scheme?.lowercase()
        if (scheme != "http" && scheme != "https") {
            return UrlValidationResult.Invalid("Only http:// and https:// URLs are allowed.")
        }

        if (uri.rawUserInfo != null) {
            return UrlValidationResult.Invalid("Embedded credentials in URLs are not supported.")
        }

        val host = uri.host?.lowercase()
        if (host.isNullOrBlank()) {
            return UrlValidationResult.Invalid("Please enter a valid host or IP address.")
        }

        val port = uri.port
        if (port != -1 && port !in 1..65535) {
            return UrlValidationResult.Invalid("Port number must be between 1 and 65535.")
        }

        val portSegment = if (port != -1) ":$port" else ""
        val pathSegment = when {
            !uri.rawPath.isNullOrEmpty() -> uri.rawPath
            uri.rawQuery != null || uri.rawFragment != null -> "/"
            else -> "/"
        }
        val querySegment = uri.rawQuery?.let { "?$it" } ?: ""
        val fragmentSegment = uri.rawFragment?.let { "#$it" } ?: ""

        return UrlValidationResult.Valid(
            normalizedUrl = "$scheme://$host$portSegment$pathSegment$querySegment$fragmentSegment"
        )
    }
}

object EduTrackUrlGuard {
    /**
     * Allows only HTTP/HTTPS requests targeting the currently configured EduTrack server origin.
     * Blocks external domains, unrelated ports, and non-HTTP schemes (file://, content://, intent://, etc.).
     */
    fun isAllowed(targetUri: Uri?, activeBaseUrl: String): Boolean {
        return isAllowed(targetUri?.toString(), activeBaseUrl)
    }

    fun isAllowed(targetUrl: String?, activeBaseUrl: String): Boolean {
        if (targetUrl.isNullOrBlank()) return false

        val target = parseHttpUri(targetUrl) ?: return false
        val active = parseHttpUri(activeBaseUrl) ?: return false

        if (target.host != active.host) return false

        return target.normalizedPort == active.normalizedPort ||
            (target.normalizedPort in STANDARD_WEB_PORTS && active.normalizedPort in STANDARD_WEB_PORTS)
    }

    private data class ParsedHttpOrigin(
        val host: String,
        val normalizedPort: Int
    )

    private fun parseHttpUri(raw: String): ParsedHttpOrigin? {
        val uri = try {
            URI(raw)
        } catch (_: Exception) {
            return null
        }

        val scheme = uri.scheme?.lowercase() ?: return null
        if (scheme != "http" && scheme != "https") return null

        val host = uri.host?.lowercase() ?: return null
        if (host.isBlank()) return null

        val normalizedPort = when {
            uri.port != -1 -> uri.port
            scheme == "https" -> 443
            else -> 80
        }
        return ParsedHttpOrigin(host = host, normalizedPort = normalizedPort)
    }

    private val STANDARD_WEB_PORTS = setOf(80, 443)
}

class ServerPreferences(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun getServerUrl(): String {
        val savedCustomUrl = prefs.getString(KEY_CUSTOM_SERVER_URL, null)
        if (!savedCustomUrl.isNullOrBlank()) {
            val validated = EduTrackUrlValidator.validateAndNormalize(savedCustomUrl)
            if (validated is UrlValidationResult.Valid) {
                return validated.normalizedUrl
            }
        }

        // Seamless migration from previous preset-only preference
        val legacyServerId = prefs.getString(KEY_LEGACY_SELECTED_SERVER, null)
        return when (legacyServerId) {
            "server_2" -> EduTrackServerPreset.LOCAL_NETWORK.url
            else -> EduTrackServerPreset.DEFAULT_URL
        }
    }

    fun setServerUrl(rawUrl: String): UrlValidationResult {
        val result = EduTrackUrlValidator.validateAndNormalize(rawUrl)
        if (result is UrlValidationResult.Valid) {
            prefs.edit()
                .putString(KEY_CUSTOM_SERVER_URL, result.normalizedUrl)
                .apply()
        }
        return result
    }

    fun resetToDefault(): String {
        prefs.edit()
            .putString(KEY_CUSTOM_SERVER_URL, EduTrackServerPreset.DEFAULT_URL)
            .apply()
        return EduTrackServerPreset.DEFAULT_URL
    }

    companion object {
        private const val PREFS_NAME = "edutrack_prefs"
        private const val KEY_CUSTOM_SERVER_URL = "custom_server_url"
        private const val KEY_LEGACY_SELECTED_SERVER = "selected_server_id"
    }
}
