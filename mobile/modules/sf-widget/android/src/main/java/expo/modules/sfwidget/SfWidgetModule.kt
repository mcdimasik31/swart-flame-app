package expo.modules.sfwidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun prefs(context: Context) = context.getSharedPreferences("sf_widget_v1", Context.MODE_PRIVATE)

private enum class WidgetSize { SMALL, MEDIUM, LARGE }
private object Dashboard {
    fun provider(size: WidgetSize): Class<out AppWidgetProvider> = when(size) {
        WidgetSize.SMALL -> SfSmallWidget::class.java
        WidgetSize.MEDIUM -> SfProgressWidget::class.java
        WidgetSize.LARGE -> SfLargeWidget::class.java
    }
    fun refresh(context: Context) {
        val manager = AppWidgetManager.getInstance(context)
        WidgetSize.values().forEach { size ->
            manager.updateAppWidget(ComponentName(context, provider(size)), render(context,size))
        }
    }
    private fun click(context: Context, route: String, request: Int): PendingIntent? {
        val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
        val scheme = if (context.packageName.endsWith(".debug")) "swartflame-preview" else "swartflame"
        intent.action = Intent.ACTION_VIEW
        intent.data = Uri.parse("$scheme://widget/$route")
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        return PendingIntent.getActivity(context,request,intent,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
    fun render(context: Context, size: WidgetSize): RemoteViews {
        val p = prefs(context)
        val enabled = p.getBoolean("enabled",false)
        val updated = p.getLong("dashboard_updated",0L)
        val ready = enabled && updated > 0L
        val small = size == WidgetSize.SMALL
        val large = size == WidgetSize.LARGE
        val layout = when(size) {
            WidgetSize.SMALL -> R.layout.sf_progress_widget_small
            WidgetSize.MEDIUM -> R.layout.sf_progress_widget
            WidgetSize.LARGE -> R.layout.sf_progress_widget_large
        }
        val v = RemoteViews(context.packageName, layout)
        fun field(id:Int,key:String) = v.setTextViewText(id,if(ready) p.getString(key,"—") else "—")
        fun action(id:Int,route:String,request:Int) { click(context,route,request)?.let { v.setOnClickPendingIntent(id,it) } }
        field(R.id.sf_widget_balance,"dashboard_balance")
        field(R.id.sf_widget_level,"dashboard_level")
        val progress = if(ready) p.getInt("dashboard_progress",0).coerceIn(0,100) else 0
        v.setProgressBar(R.id.sf_widget_progress,100,progress,false)
        v.setTextViewText(R.id.sf_widget_percent,if(ready) "$progress%" else "—")
        val flag = if(ready) p.getString("dashboard_flag","") ?: "" else ""
        v.setViewVisibility(R.id.sf_widget_flag,if(flag == "A" || flag == "A+") View.VISIBLE else View.GONE)
        v.setTextViewText(R.id.sf_widget_flag,flag)
        action(R.id.sf_widget_root,"home",0)
        action(R.id.sf_widget_sparks,"sparks",1)
        action(R.id.sf_widget_rank,"account",2)
        if(!small){
            field(R.id.sf_widget_tasks,"dashboard_tasks")
            field(R.id.sf_widget_notices,"dashboard_notices")
            val eventAt = if(ready) p.getLong("dashboard_event",0L) else 0L
            val eventLabel = if(eventAt > System.currentTimeMillis()) SimpleDateFormat("dd.MM HH:mm",Locale("ru","RU")).format(Date(eventAt)) else "—"
            v.setTextViewText(R.id.sf_widget_event,eventLabel)
            val label = when {
                ready -> "Данные: "+SimpleDateFormat("dd.MM HH:mm",Locale("ru","RU")).format(Date(updated))
                enabled -> "Ожидаем обновление"
                else -> "Откройте приложение · Настройки"
            }
            v.setTextViewText(R.id.sf_widget_time,label)
            action(R.id.sf_widget_missions,"bonuses",3)
            action(R.id.sf_widget_notifications,"notifications",4)
            action(R.id.sf_widget_events,"events",5)
        }
        if(large){
            v.setTextViewText(R.id.sf_widget_name,if(ready) p.getString("dashboard_name","Swart Flame") else "Swart Flame")
            v.setTextViewText(R.id.sf_widget_role,if(ready) p.getString("dashboard_role","Участник вселенной") else "Откройте приложение")
            action(R.id.sf_widget_profile,"account",2)
            action(R.id.sf_widget_shop,"sparks",1)
        }
        return v
    }
}
class SfProgressWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { id -> manager.updateAppWidget(id, Dashboard.render(context,WidgetSize.MEDIUM)) }
    }
}
class SfSmallWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { id -> manager.updateAppWidget(id, Dashboard.render(context,WidgetSize.SMALL)) }
    }
}
class SfLargeWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { id -> manager.updateAppWidget(id, Dashboard.render(context,WidgetSize.LARGE)) }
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
                Dashboard.refresh(context)
                false
            } else p.getBoolean("enabled",false)
        }
        Function("setEnabled") { owner: String, enabled: Boolean ->
            val p = prefs(context)
            p.edit().clear().apply()
            if (enabled && owner.isNotBlank()) p.edit().putString("owner",owner).putBoolean("enabled",true).apply()
            Dashboard.refresh(context)
        }
        Function("updateDashboard") { owner: String, raw: String ->
            val p = prefs(context)
            if (owner.isNotBlank() && p.getBoolean("enabled",false) && p.getString("owner","") == owner && raw.length <= 2048) {
                val d = JSONObject(raw)
                val flag = d.optString("flag","").takeIf { it == "A" || it == "A+" } ?: ""
                p.edit().putString("dashboard_balance",d.optString("balance","—").take(18))
                    .putString("dashboard_level",d.optString("level","—").take(12))
                    .putInt("dashboard_progress",d.optInt("progress",0).coerceIn(0,100))
                    .putString("dashboard_tasks",d.optString("tasks","—").take(16))
                    .putString("dashboard_notices",d.optString("notices","—").take(12))
                    .putLong("dashboard_event",d.optLong("eventAt",0L))
                    .putString("dashboard_name",d.optString("name","").take(60))
                    .putString("dashboard_role",d.optString("role","").take(40))
                    .putString("dashboard_flag",flag)
                    .putLong("dashboard_updated",System.currentTimeMillis()).apply()
                Dashboard.refresh(context)
            }
        }
        Function("requestPin") { requested: String ->
            val size = when(requested) {
                "small" -> WidgetSize.SMALL
                "large" -> WidgetSize.LARGE
                else -> WidgetSize.MEDIUM
            }
            val manager = AppWidgetManager.getInstance(context)
            manager.isRequestPinAppWidgetSupported && manager.requestPinAppWidget(ComponentName(context,Dashboard.provider(size)),null,null)
        }
    }
}
