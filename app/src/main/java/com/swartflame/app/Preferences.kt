package com.swartflame.app
import android.content.Context
import androidx.datastore.preferences.core.*
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import java.io.IOException
private val Context.settingsStore by preferencesDataStore("settings")
data class Settings(val theme: String = "dark", val language: String = "system", val notifications: Boolean = false, val favorites: Set<String> = emptySet())
class Preferences(private val context: Context) {
    private val theme = stringPreferencesKey("theme")
    private val language = stringPreferencesKey("language")
    private val notifications = booleanPreferencesKey("notifications")
    private val favorites = stringSetPreferencesKey("favorites")
    val settings = context.settingsStore.data.catch { if (it is IOException) emit(emptyPreferences()) else throw it }.map { Settings(it[theme] ?: "dark", it[language] ?: "system", it[notifications] ?: false, it[favorites] ?: emptySet()) }
    suspend fun theme(value: String) { context.settingsStore.edit { it[theme] = value } }
    suspend fun language(value: String) { context.settingsStore.edit { it[language] = value } }
    suspend fun notifications(value: Boolean) { context.settingsStore.edit { it[notifications] = value } }
    suspend fun favorite(id: String) { context.settingsStore.edit { p -> val old = p[favorites] ?: emptySet(); p[favorites] = if (id in old) old-id else old+id } }
}
