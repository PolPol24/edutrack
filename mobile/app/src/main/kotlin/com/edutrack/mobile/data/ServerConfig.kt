package com.edutrack.mobile.data

import android.content.Context
import android.net.Uri

enum class EduTrackServer(
    val id: String,
    val displayName: String,
    val subtitle: String,
    internal val url: String,
    internal val allowedHost: String,
    internal val allowedPorts: Set<Int>
) {
    SERVER_1(
        id = "server_1",
        displayName = "Server 1",
        subtitle = "Primary Campus Server",
        url = "https://192.168.1.61:3001/",
        allowedHost = "192.168.1.61",
        allowedPorts = setOf(3001)
    ),
    SERVER_2(
        id = "server_2",
        displayName = "Server 2",
        subtitle = "Local Network Server",
        url = "https://edutrack.local/",
        allowedHost = "edutrack.local",
        allowedPorts = setOf(80, 443)
    );

    companion object {
        fun fromId(id: String?): EduTrackServer =
            entries.firstOrNull { it.id == id } ?: SERVER_1
    }
}

object EduTrackUrlGuard {
    /**
     * Strictly allows only HTTP/HTTPS requests targeting one of the configured EduTrack servers.
     * Blocks all other domains, IPs, ports, and non-HTTP schemes (file://, content://, intent://, etc.).
     */
    fun isAllowed(uri: Uri?): Boolean {
        if (uri == null) return false
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme != "http" && scheme != "https") return false

        val host = uri.host?.lowercase() ?: return false
        val normalizedPort = when {
            uri.port != -1 -> uri.port
            scheme == "https" -> 443
            else -> 80
        }

        return EduTrackServer.entries.any { server ->
            host == server.allowedHost && normalizedPort in server.allowedPorts
        }
    }
}

class ServerPreferences(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun getSelectedServer(): EduTrackServer {
        val savedId = prefs.getString(KEY_SELECTED_SERVER, null)
        return EduTrackServer.fromId(savedId)
    }

    fun setSelectedServer(server: EduTrackServer) {
        prefs.edit().putString(KEY_SELECTED_SERVER, server.id).apply()
    }

    companion object {
        private const val PREFS_NAME = "edutrack_prefs"
        private const val KEY_SELECTED_SERVER = "selected_server_id"
    }
}
