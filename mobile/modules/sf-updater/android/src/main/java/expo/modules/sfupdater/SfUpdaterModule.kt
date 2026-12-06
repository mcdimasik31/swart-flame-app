package expo.modules.sfupdater

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean

class SfUpdateProvider : FileProvider()

class SfUpdaterModule : Module() {
    private val context get() = requireNotNull(appContext.reactContext)
    private val running = AtomicBoolean(false)
    private val cancelled = AtomicBoolean(false)
    @Volatile private var percent = -1
    private val maxBytes = 250L * 1024 * 1024
    private val production = "com.swartflame.app"
    private val hosts = setOf("github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com")
    private fun assertProduction(ctx: Context) {
        check(ctx.packageName == production) { "Production only" }
    }
    private fun target(ctx: Context) = File(File(ctx.cacheDir, "sf-updates"), "update.apk")
    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it.toInt() and 255) }
    private fun digest(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buf = ByteArray(65536)
            while (true) {
                val n = input.read(buf)
                if (n < 0) break
                md.update(buf, 0, n)
            }
        }
        return hex(md.digest())
    }
    @Suppress("DEPRECATION")
    private fun version(p: PackageInfo): Long = if (Build.VERSION.SDK_INT >= 28) p.longVersionCode else p.versionCode.toLong()
    @Suppress("DEPRECATION")
    private fun signers(p: PackageInfo): Set<String> {
        val signatures = if (Build.VERSION.SDK_INT >= 28) p.signingInfo?.apkContentsSigners else p.signatures
        return signatures?.map { hex(MessageDigest.getInstance("SHA-256").digest(it.toByteArray())) }?.toSet() ?: emptySet()
    }
    @Suppress("DEPRECATION")
    private fun verify(ctx: Context, file: File, hash: String, expected: Int) {
        check(file.isFile && file.length() in 1..maxBytes && digest(file) == hash) { "APK SHA-256 mismatch" }
        val pm = ctx.packageManager
        val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
        val installed = pm.getPackageInfo(ctx.packageName, flags)
        val candidate = requireNotNull(pm.getPackageArchiveInfo(file.absolutePath, flags)) { "Invalid APK" }
        check(candidate.packageName == production && version(candidate) == expected.toLong() && version(candidate) > version(installed)) { "APK package or version mismatch" }
        val current = signers(installed)
        check(current.isNotEmpty() && signers(candidate) == current) { "APK signing certificate mismatch" }
    }
    private fun connection(initial: URL): HttpsURLConnection {
        var url = initial
        repeat(6) {
            check(url.protocol == "https" && url.host in hosts && url.userInfo == null && (url.port == -1 || url.port == 443)) { "Invalid download host" }
            val conn = url.openConnection() as HttpsURLConnection
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 15000
            conn.readTimeout = 20000
            conn.setRequestProperty("Accept-Encoding", "identity")
            try {
                val status = conn.responseCode
                if (status in setOf(301,302,303,307,308)) {
                    val next = requireNotNull(conn.getHeaderField("Location")) { "Missing redirect" }
                    url = URL(url,next)
                    conn.disconnect()
                } else {
                    check(status == 200) { "Download HTTP error" }
                    return conn
                }
            } catch (e: Exception) {
                conn.disconnect()
                throw e
            }
        }
        error("Too many redirects")
    }
    override fun definition() = ModuleDefinition {
        Name("SfUpdater")
        Function("progress") { percent }
        Function("cancel") { cancelled.set(true) }
        AsyncFunction("download") { raw: String, hash: String, expected: Int ->
            val ctx = context
            assertProduction(ctx)
            check(hash.matches(Regex("[a-f0-9]{64}")) && expected > 0) { "Invalid manifest" }
            val url = URL(raw)
            check(url.host == "github.com" && url.query == null && url.ref == null &&
                url.path.matches(Regex("/mcdimasik31/swart-flame-app/releases/download/v[0-9]+\\.[0-9]+\\.[0-9]+-$expected/Swart-Flame-[0-9]+\\.[0-9]+\\.[0-9]+\\.apk"))) { "Invalid release URL" }
            check(running.compareAndSet(false,true)) { "Updater busy" }
            cancelled.set(false)
            percent = -1
            val dest = target(ctx)
            val part = File(dest.parentFile,"download.part.apk")
            try {
                dest.parentFile?.mkdirs()
                dest.delete()
                part.delete()
                check((dest.parentFile?.usableSpace ?: 0L) >= 300L * 1024 * 1024) { "Not enough space" }
                val conn = connection(url)
                try {
                    val length = conn.contentLengthLong
                    check(length == -1L || length in 1..maxBytes) { "Invalid APK size" }
                    conn.inputStream.use { input ->
                        part.outputStream().use { out ->
                            val buf = ByteArray(65536)
                            var count = 0L
                            val started = android.os.SystemClock.elapsedRealtime()
                            while (true) {
                                check(!cancelled.get()) { "Download cancelled" }
                                check(android.os.SystemClock.elapsedRealtime()-started < 900000) { "Download timeout" }
                                val n = input.read(buf)
                                if (n < 0) break
                                count += n
                                check(count <= maxBytes) { "APK too large" }
                                out.write(buf,0,n)
                                if (length > 0) percent = (count * 100 / length).toInt().coerceIn(0,99)
                            }
                            check(length < 0 || count == length) { "Incomplete download" }
                        }
                    }
                } finally { conn.disconnect() }
                check(!cancelled.get()) { "Download cancelled" }
                verify(ctx,part,hash,expected)
                check(!cancelled.get() && part.renameTo(dest)) { "Cannot save update" }
                percent = 100
            } finally {
                part.delete()
                running.set(false)
                if (percent != 100) { dest.delete(); percent = -1 }
            }
        }
        AsyncFunction("install") { hash: String, expected: Int ->
            val ctx = context
            assertProduction(ctx)
            check(running.compareAndSet(false,true)) { "Updater busy" }
            try {
                val file = target(ctx)
                verify(ctx,file,hash,expected)
                if (!ctx.packageManager.canRequestPackageInstalls()) {
                    ctx.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+ctx.packageName)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    "permission"
                } else {
                    val uri = FileProvider.getUriForFile(ctx,ctx.packageName+".sfupdates",file)
                    ctx.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION))
                    "installer"
                }
            } finally { running.set(false) }
        }
    }
}
