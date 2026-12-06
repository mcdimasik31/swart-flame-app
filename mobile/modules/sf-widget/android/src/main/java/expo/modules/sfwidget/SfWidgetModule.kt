package expo.modules.sfwidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.widget.RemoteViews
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun prefs(context: Context) = context.getSharedPreferences("sf_widget_v1", Context.MODE_PRIVATE)

class SfProgressWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { id -> manager.updateAppWidget(id, render(context)) }
    }
    companion object {
        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, SfProgressWidget::class.java)
            manager.updateAppWidget(component, render(context))
        }
        private fun render(context: Context): RemoteViews {
            val p = prefs(context)
            val enabled = p.getBoolean("enabled", false)
            val v = RemoteViews(context.packageName, R.layout.sf_progress_widget)
            v.setTextViewText(R.id.sf_widget_balance, if (enabled) p.getString("balance","Искры —") else "Искры —")
            v.setTextViewText(R.id.sf_widget_level, if (enabled) p.getString("level","Откройте приложение") else "Откройте приложение")
            v.setTextViewText(R.id.sf_widget_tasks, if (enabled) p.getString("tasks","Ожидаем обновление") else "Настройки → Виджет")
            val updated = p.getLong("updated",0L)
            val label = if (enabled && updated > 0) "Данные: " + SimpleDateFormat("dd.MM HH:mm", Locale("ru","RU")).format(Date(updated)) else ""
            v.setTextViewText(R.id.sf_widget_time,label)
            context.packageManager.getLaunchIntentForPackage(context.packageName)?.let { intent ->
                val click = PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                v.setOnClickPendingIntent(R.id.sf_widget_root, click)
            }
            return v
        }
    }
}
class SfWidgetModule : Module() {
    private val context get() = requireNotNull(appContext.reactContext)
    override fun definition() = ModuleDefinition {
        Name("SfWidget")
        Function("bind") { owner: String ->
            val p = prefs(context)
            if (owner.isBlank() || p.getString("owner","") != owner) {
                p.edit().clear().apply()
                SfProgressWidget.refresh(context)
                false
            } else p.getBoolean("enabled",false)
        }
        Function("setEnabled") { owner: String, enabled: Boolean ->
            val p = prefs(context)
            p.edit().clear().apply()
            if (enabled && owner.isNotBlank()) p.edit().putString("owner",owner).putBoolean("enabled",true).apply()
            SfProgressWidget.refresh(context)
        }
        Function("update") { owner: String, balance: String, level: String, tasks: String ->
            val p = prefs(context)
            if (owner.isNotBlank() && p.getBoolean("enabled",false) && p.getString("owner","") == owner) {
                p.edit().putString("balance",balance.take(40)).putString("level",level.take(40))
                    .putString("tasks",tasks.take(60)).putLong("updated",System.currentTimeMillis()).apply()
                SfProgressWidget.refresh(context)
            }
        }
        Function("requestPin") {
            val manager = AppWidgetManager.getInstance(context)
            manager.isRequestPinAppWidgetSupported && manager.requestPinAppWidget(ComponentName(context,SfProgressWidget::class.java),null,null)
        }
    }
}
