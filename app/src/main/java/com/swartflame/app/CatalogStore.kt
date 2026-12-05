package com.swartflame.app

import android.content.Context
import android.util.AtomicFile
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.net.URL
import java.security.MessageDigest
import javax.net.ssl.HttpsURLConnection

enum class CatalogStatus { LOCAL, CACHED, SYNCING, ONLINE, OFFLINE }
data class CatalogSnapshot(val catalog: Catalog, val status: CatalogStatus)

/** All operations are called on Dispatchers.IO. Only validated content replaces the private cache. */
class CatalogStore(private val context: Context, private val endpoint: String = BuildConfig.CATALOG_URL) {
    val configured: Boolean get() = endpoint.isNotBlank() && safeHttps(endpoint)
    private val cache by lazy {
        val key = MessageDigest.getInstance("SHA-256").digest(endpoint.toByteArray()).joinToString("") { "%02x".format(it.toInt() and 0xff) }
        AtomicFile(File(context.filesDir, "catalog-$key.json"))
    }
    fun initial(): CatalogSnapshot {
        if (configured) {
            val saved = runCatching {
                cache.openRead().use { Catalog.parseValidated(readLimited(it)) }
            }.getOrNull()
            if (saved != null) return CatalogSnapshot(saved, CatalogStatus.CACHED)
        }
        return CatalogSnapshot(Catalog.load(context), CatalogStatus.LOCAL)
    }

    @Throws(IOException::class)
    fun refresh(): CatalogSnapshot {
        require(configured)
        val connection = URL(endpoint).openConnection() as HttpsURLConnection
        val source = try {
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 8000
            connection.readTimeout = 8000
            connection.requestMethod = "GET"
            connection.setRequestProperty("Accept", "application/json")
            connection.useCaches = false
            if (connection.responseCode != 200) throw IOException("Catalog HTTP " + connection.responseCode)
            if (connection.contentLengthLong > MAX_BYTES) throw IOException("Catalog too large")
            connection.inputStream.use { readLimited(it) }
        } finally {
            connection.disconnect()
        }
        val catalog = Catalog.parseValidated(source)
        val stream = cache.startWrite()
        try {
            stream.write(source.toByteArray(Charsets.UTF_8))
            cache.finishWrite(stream)
        } catch (e: Exception) {
            cache.failWrite(stream)
            throw e
        }
        return CatalogSnapshot(catalog, CatalogStatus.ONLINE)
    }

    companion object {
        const val MAX_BYTES = 2 * 1024 * 1024
        fun readLimited(input: java.io.InputStream): String {
            val buffer = ByteArray(8192)
            val output = ByteArrayOutputStream()
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                if (output.size() + count > MAX_BYTES) throw IOException("Catalog too large")
                output.write(buffer, 0, count)
            }
            return output.toByteArray().toString(Charsets.UTF_8)
        }
    }
}
