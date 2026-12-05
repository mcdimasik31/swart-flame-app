package com.swartflame.app
import android.content.Context
import org.json.JSONObject
import java.net.URI
fun safeHttps(value: String): Boolean = runCatching {
    val uri = URI(value)
    uri.scheme.equals("https", true) && !uri.host.isNullOrBlank() && uri.userInfo == null
}.getOrDefault(false)
data class Entry(val id: String, val titleRu: String, val titleEn: String, val bodyRu: String, val bodyEn: String, val image: String, val date: String, val read: String, val buy: String, val audio: String) {
    fun title(ru: Boolean) = (if (ru) titleRu.ifBlank { titleEn } else titleEn.ifBlank { titleRu })
    fun body(ru: Boolean) = (if (ru) bodyRu.ifBlank { bodyEn } else bodyEn.ifBlank { bodyRu })
}
data class Author(val name: String, val bioRu: String, val bioEn: String, val photo: String, val links: List<Pair<String,String>>)
data class Catalog(val news: List<Entry>, val books: List<Entry>, val tracks: List<Entry>, val author: Author) {
    companion object {
        fun load(context: Context): Catalog = parse(context.assets.open("catalog.json").bufferedReader().use { it.readText() })
        fun parse(source: String): Catalog {
            val root = JSONObject(source)
            fun entries(key: String): List<Entry> {
                val arr = root.optJSONArray(key) ?: return emptyList()
                return (0 until arr.length()).mapNotNull { i -> arr.optJSONObject(i)?.let { o ->
                    Entry(o.optString("id"),o.optString("titleRu"),o.optString("titleEn"),o.optString("bodyRu"),o.optString("bodyEn"),o.optString("image"),o.optString("date"),o.optString("read"),o.optString("buy"),o.optString("audio"))
                }}.filter { it.id.isNotBlank() && (it.titleRu.isNotBlank() || it.titleEn.isNotBlank()) }.distinctBy { it.id }
            }
            val a = root.optJSONObject("author") ?: JSONObject()
            val links = a.optJSONArray("links")
            return Catalog(entries("news"),entries("books"),entries("tracks"),Author(a.optString("name","Swart Flame"),a.optString("bioRu"),a.optString("bioEn"),a.optString("photo"),(0 until (links?.length() ?: 0)).mapNotNull { i -> links?.optJSONObject(i)?.let { it.optString("label") to it.optString("url") } }.filter { safeHttps(it.second) }))
        }
    }
}
