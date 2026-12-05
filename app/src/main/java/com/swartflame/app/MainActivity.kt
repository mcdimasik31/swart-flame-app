package com.swartflame.app

import android.Manifest
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.Crossfade
import androidx.compose.foundation.Image
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import coil3.compose.AsyncImage
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Locale

private val Gold = Color(0xFFFFC107)
private val Charcoal = Color(0xFF1A1A1A)
private val Dark = darkColorScheme(primary = Gold, onPrimary = Charcoal, background = Charcoal, surface = Color(0xFF242424), onSurface = Color.White, onBackground = Color.White, surfaceVariant = Color(0xFF333333), onSurfaceVariant = Color(0xFFCCCCCC), secondaryContainer = Color(0xFF453A1D), onSecondaryContainer = Gold)
private val Light = lightColorScheme(primary = Color(0xFF795B00), onPrimary = Color.White, background = Color(0xFFF7F7F7), surface = Color.White, onSurface = Charcoal, onBackground = Charcoal, surfaceVariant = Color(0xFFECE8DF), onSurfaceVariant = Color(0xFF49463F), secondaryContainer = Color(0xFFFFE6A0), onSecondaryContainer = Charcoal)
private fun tr(ru: Boolean, r: String, e: String) = if (ru) r else e

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val prefs = Preferences(applicationContext)
        setContent { SwartFlame(prefs) }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SwartFlame(prefs: Preferences) {
    val ctx = LocalContext.current
    val settings by prefs.settings.collectAsState(initial = Settings())
    val ru = settings.language == "ru" || (settings.language == "system" && Locale.getDefault().language == "ru")
    val dark = when(settings.theme) { "system" -> isSystemInDarkTheme(); "light" -> false; else -> true }
    val scope = rememberCoroutineScope()
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val store = remember { CatalogStore(ctx.applicationContext) }
    var catalog by remember { mutableStateOf<Catalog?>(null) }
    var failed by remember { mutableStateOf(false) }
    var retry by remember { mutableIntStateOf(0) }
    var status by remember { mutableStateOf(CatalogStatus.LOCAL) }
    var refreshing by remember { mutableStateOf(false) }
    LaunchedEffect(retry) {
        failed = false
        refreshing = true
        try {
            if (catalog == null) {
                val initial = withContext(Dispatchers.IO) { store.initial() }
                catalog = initial.catalog
                status = initial.status
            }
            if (store.configured) {
                status = CatalogStatus.SYNCING
                val fresh = withContext(Dispatchers.IO) { store.refresh() }
                catalog = fresh.catalog
                status = fresh.status
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            failed = catalog == null
            status = CatalogStatus.OFFLINE
        } finally {
            refreshing = false
        }
    }
    val syncLabel = when (status) {
        CatalogStatus.LOCAL -> tr(ru,"Локальный каталог","Local catalog")
        CatalogStatus.CACHED -> tr(ru,"Сохранённый каталог","Saved catalog")
        CatalogStatus.SYNCING -> tr(ru,"Синхронизация…","Syncing…")
        CatalogStatus.ONLINE -> tr(ru,"Каталог обновлён","Catalog up to date")
        CatalogStatus.OFFLINE -> tr(ru,"Нет связи · сохранённые данные","Offline · saved content")
    }
    var controller by remember { mutableStateOf<MediaController?>(null) }
    DisposableEffect(Unit) {
        val future = MediaController.Builder(ctx, SessionToken(ctx, ComponentName(ctx, PlaybackService::class.java))).buildAsync()
        future.addListener({ runCatching { future.get() }.onSuccess { controller = it } }, ContextCompat.getMainExecutor(ctx))
        onDispose { MediaController.releaseFuture(future) }
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { allowed -> scope.launch { prefs.notifications(allowed) } }
    val notifyToggle: (Boolean) -> Unit = { enabled ->
        if (enabled && Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        else scope.launch { prefs.notifications(enabled) }
    }
    val tabs = listOf(tr(ru,"Новости","News"),tr(ru,"Книги","Books"),tr(ru,"Музыка","Music"),tr(ru,"Автор","Author"),tr(ru,"Настройки","Settings"))
    val icons = listOf(Icons.Default.Home, Icons.Default.List, Icons.Default.PlayArrow, Icons.Default.Person, Icons.Default.Settings)
    MaterialTheme(colorScheme = if(dark) Dark else Light) {
        Scaffold(
            topBar = { TopAppBar(title = { Row(verticalAlignment = Alignment.CenterVertically) {
                Image(painterResource(R.drawable.brand_logo), null, Modifier.size(46.dp), contentScale = ContentScale.Fit)
                Spacer(Modifier.width(10.dp)); Column { Text("Swart Flame", fontWeight = FontWeight.Bold); Text(tr(ru,"Черное Пламя","Books • Music • Creativity"), style = MaterialTheme.typography.labelSmall) }
            } }, actions = {
                if (store.configured) {
                    if (refreshing) CircularProgressIndicator(Modifier.padding(12.dp).size(24.dp), strokeWidth = 2.dp)
                    else IconButton(onClick = { retry++ }) { Icon(Icons.Default.Refresh, tr(ru,"Обновить контент","Refresh content")) }
                }
            }) },
            bottomBar = { Column { if (tab != 2) MiniPlayer(controller, ru) { tab = 2 }; NavigationBar { tabs.forEachIndexed { index, label -> NavigationBarItem(selected = tab == index, onClick = { tab = index }, icon = { Icon(icons[index], null) }, label = { Text(label, maxLines = 1, style = MaterialTheme.typography.labelSmall) }) } } } }
        ) { padding ->
            Box(Modifier.fillMaxSize().padding(padding)) {
                Crossfade(targetState = tab, label = "tab") { page ->
                    if (page == 4) SettingsPage(ru,settings,{ scope.launch { prefs.theme(it) } },{ scope.launch { prefs.language(it) } },notifyToggle,store.configured,syncLabel,refreshing,{ retry++ })
                    else if (failed) Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) { Text(tr(ru,"Не удалось загрузить каталог","Catalog unavailable")); Button(onClick = { retry++ }) { Text(tr(ru,"Повторить","Retry")) } }
                    else if (catalog == null) Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                    else catalog?.let { c -> when(page) {
                        0 -> NewsPage(c.news, ru)
                        1 -> BooksPage(c.books, ru, settings.favorites) { scope.launch { prefs.favorite(it) } }
                        2 -> MusicPage(c.tracks, ru, controller)
                        3 -> AuthorPage(c.author, ru)
                        else -> Unit
                    } }
                }
            }
        }
    }
}

@Composable private fun Header(title: String, subtitle: String) { Column { Text(title, style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.Bold); Text(subtitle, color = MaterialTheme.colorScheme.onSurfaceVariant) } }
@Composable private fun EmptyCard(message: String) { Card(Modifier.fillMaxWidth()) { Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) { Text(message, style = MaterialTheme.typography.bodyLarge) } } }
@Composable private fun BrandImage(url: String, modifier: Modifier) { if (safeHttps(url)) AsyncImage(model = url, contentDescription = null, modifier = modifier, contentScale = ContentScale.Crop, error = painterResource(R.drawable.brand_logo), placeholder = painterResource(R.drawable.brand_logo)) else Image(painterResource(R.drawable.brand_logo), null, modifier, contentScale = ContentScale.Fit) }
private fun openLink(ctx: android.content.Context, url: String, ru: Boolean) { if (!safeHttps(url)) return; runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }.onFailure { Toast.makeText(ctx, tr(ru,"Не удалось открыть ссылку","Unable to open link"),Toast.LENGTH_SHORT).show() } }
@Composable private fun GoldButton(label: String, onClick: () -> Unit) { Button(onClick = onClick, colors = ButtonDefaults.buttonColors(containerColor = Gold, contentColor = Charcoal)) { Text(label, fontWeight = FontWeight.SemiBold) } }

@Composable private fun NewsPage(news: List<Entry>, ru: Boolean) {
    val ctx = LocalContext.current
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item { Header(tr(ru,"Новости","News"),tr(ru,"События и новинки","Events and releases")) }
        item { Card(Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = Charcoal, contentColor = Color.White)) { Column(Modifier.padding(20.dp)) { Image(painterResource(R.drawable.brand_logo), null, Modifier.fillMaxWidth().height(170.dp)); Text("SWART FLAME", color = Gold, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold); Text(tr(ru,"Мир авторского творчества","A world of creativity")) } } }
        if (news.isEmpty()) item { EmptyCard(tr(ru,"Публикаций пока нет. Здесь появятся новости автора.","No posts yet. Author news will appear here.")) }
        items(news, key = { it.id }) { n -> var expanded by rememberSaveable(n.id) { mutableStateOf(false) }; Card(Modifier.fillMaxWidth()) { Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { if (safeHttps(n.image)) BrandImage(n.image, Modifier.fillMaxWidth().height(180.dp)); Text(n.date, style = MaterialTheme.typography.labelMedium); Text(n.title(ru), style = MaterialTheme.typography.titleLarge); Text(n.body(ru), maxLines = if(expanded) Int.MAX_VALUE else 4); Row { if (n.body(ru).isNotBlank()) TextButton(onClick = { expanded = !expanded }) { Text(if(expanded) tr(ru,"Свернуть","Less") else tr(ru,"Ещё","More")) }; TextButton(onClick = { val share = Intent(Intent.ACTION_SEND).apply { type="text/plain"; putExtra(Intent.EXTRA_TEXT, n.title(ru)+"\n"+n.body(ru)) }; ctx.startActivity(Intent.createChooser(share,null)) }) { Text(tr(ru,"Поделиться","Share")) } } } } }
    }
}

@Composable private fun BooksPage(books: List<Entry>, ru: Boolean, favorites: Set<String>, favorite: (String)->Unit) {
    val ctx = LocalContext.current
    var query by rememberSaveable { mutableStateOf("") }
    var onlyFav by rememberSaveable { mutableStateOf(false) }
    val filtered = books.filter { (!onlyFav || it.id in favorites) && (it.title(ru).contains(query,true) || it.body(ru).contains(query,true)) }
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(18.dp),verticalArrangement=Arrangement.spacedBy(14.dp)) {
        item { Header(tr(ru,"Книги","Books"),tr(ru,"Библиотека автора","Author's library")) }
        item { OutlinedTextField(query,{query=it},Modifier.fillMaxWidth(),singleLine=true,label={Text(tr(ru,"Поиск книг","Search books"))},leadingIcon={Icon(Icons.Default.Search,null)}); FilterChip(selected=onlyFav,onClick={onlyFav=!onlyFav},label={Text(tr(ru,"Избранное","Favorites"))}) }
        if(filtered.isEmpty()) item { EmptyCard(if(books.isEmpty()) tr(ru,"Книги пока не добавлены.","No books added yet.") else tr(ru,"Ничего не найдено.","No results.")) }
        items(filtered,key={it.id}) { b -> Card(Modifier.fillMaxWidth()) { Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(10.dp)) { Row(verticalAlignment=Alignment.Top) { BrandImage(b.image,Modifier.width(92.dp).height(130.dp)); Spacer(Modifier.width(12.dp)); Column(Modifier.weight(1f)) { Text(b.title(ru),style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold); Text(b.body(ru)) }; IconButton(onClick={favorite(b.id)}) { Icon(Icons.Default.Favorite,tr(ru,"Избранное","Favorite"),tint=if(b.id in favorites) Gold else MaterialTheme.colorScheme.onSurfaceVariant) } }; if(safeHttps(b.read)) GoldButton(tr(ru,"Читать онлайн","Read online")){openLink(ctx,b.read,ru)} else if(safeHttps(b.buy)) GoldButton(tr(ru,"Купить","Buy")){openLink(ctx,b.buy,ru)} else Text(tr(ru,"Ссылка пока недоступна","Link unavailable"),style=MaterialTheme.typography.labelMedium) } } }
    }
}

@Composable private fun MusicPage(tracks: List<Entry>,ru:Boolean,controller:MediaController?) {
    val ctx=LocalContext.current
    val playlist = tracks.filter { safeHttps(it.audio) }
    val picker=rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if(uri!=null && controller!=null) { runCatching { ctx.contentResolver.takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION) }; controller.setMediaItem(MediaItem.Builder().setUri(uri).setMediaMetadata(MediaMetadata.Builder().setTitle(uri.lastPathSegment?.substringAfterLast('/') ?: tr(ru,"Локальная композиция","Local track")).build()).build()); controller.prepare(); controller.play() }
    }
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(18.dp),verticalArrangement=Arrangement.spacedBy(14.dp)) {
        item { Header(tr(ru,"Музыка","Music"),tr(ru,"Авторские композиции","Original music")) }
        item { PlayerPanel(controller,ru) }
        item { OutlinedButton(onClick={picker.launch(arrayOf("audio/*"))},enabled=controller!=null) { Text(tr(ru,"Открыть аудиофайл","Open audio file")) } }
        if(tracks.isEmpty()) item { EmptyCard(tr(ru,"Авторские треки пока не опубликованы.","No author tracks published yet.")) }
        items(tracks,key={it.id}) { t -> Card(Modifier.fillMaxWidth()) { Row(Modifier.padding(12.dp),verticalAlignment=Alignment.CenterVertically) { BrandImage(t.image,Modifier.size(64.dp)); Spacer(Modifier.width(12.dp)); Column(Modifier.weight(1f)) { Text(t.title(ru),fontWeight=FontWeight.Bold); Text("Swart Flame") }; IconButton(enabled=controller!=null && safeHttps(t.audio),onClick={ controller?.let { p -> p.setMediaItems(playlist.map { x -> MediaItem.Builder().setUri(x.audio).setMediaId(x.id).setMediaMetadata(MediaMetadata.Builder().setTitle(x.title(ru)).setArtist("Swart Flame").build()).build() },playlist.indexOf(t),0); p.prepare();p.play() } }) { Icon(Icons.Default.PlayArrow,tr(ru,"Воспроизвести","Play")) } } } }
    }
}

@Composable private fun PlayerPanel(p:MediaController?,ru:Boolean) {
    var title by remember { mutableStateOf("") }; var playing by remember { mutableStateOf(false) }; var pos by remember { mutableLongStateOf(0) }; var dur by remember { mutableLongStateOf(0) }; var error by remember { mutableStateOf(false) }; var shuffle by remember { mutableStateOf(false) }; var repeat by remember { mutableIntStateOf(Player.REPEAT_MODE_OFF) }; var hasNext by remember { mutableStateOf(false) }; var hasPrevious by remember { mutableStateOf(false) }
    LaunchedEffect(p) { while(p!=null) { title=p.mediaMetadata.title?.toString().orEmpty(); playing=p.isPlaying; pos=p.currentPosition.coerceAtLeast(0); dur=p.duration.coerceAtLeast(0); error=p.playerError!=null; shuffle=p.shuffleModeEnabled; repeat=p.repeatMode; hasNext=p.hasNextMediaItem(); hasPrevious=p.hasPreviousMediaItem(); delay(300) } }
    fun fmt(ms:Long) = "%d:%02d".format(ms/60000,(ms/1000)%60)
    Card(Modifier.fillMaxWidth(),colors=CardDefaults.cardColors(containerColor=Charcoal,contentColor=Color.White)) { Column(Modifier.padding(18.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(10.dp)) { Image(painterResource(R.drawable.brand_logo),null,Modifier.size(168.dp)); Text(title.ifBlank{tr(ru,"Выбери композицию","Choose a track")},style=MaterialTheme.typography.titleLarge); if(error) Text(tr(ru,"Ошибка воспроизведения","Playback error"),color=Color(0xFFFFB4AB)); Slider(value=if(dur>0)(pos.toFloat()/dur).coerceIn(0f,1f) else 0f,onValueChange={p?.seekTo((it*dur).toLong())},enabled=p!=null&&dur>0,colors=SliderDefaults.colors(thumbColor=Gold,activeTrackColor=Gold)); Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){Text(fmt(pos));Text(fmt(dur))}; Row(verticalAlignment=Alignment.CenterVertically) { TextButton(enabled=hasPrevious,onClick={p?.seekToPreviousMediaItem()}){Text("⏮",color=if(hasPrevious) Gold else Color.Gray)}; Button(enabled=title.isNotBlank(),onClick={if(playing)p?.pause() else { if(error)p?.prepare();p?.play() }},colors=ButtonDefaults.buttonColors(containerColor=Gold,contentColor=Charcoal)){Text(if(playing)tr(ru,"Пауза","Pause") else tr(ru,"Играть","Play"))}; TextButton(enabled=hasNext,onClick={p?.seekToNextMediaItem()}){Text("⏭",color=if(hasNext) Gold else Color.Gray)} }; Row { TextButton(onClick={p?.shuffleModeEnabled=!shuffle},enabled=p!=null){Text(tr(ru,"Случайно","Shuffle"),color=if(shuffle)Gold else Color.LightGray)}; TextButton(onClick={p?.repeatMode=(repeat+1)%3},enabled=p!=null){Text(tr(ru,"Повтор","Repeat")+" "+when(repeat){Player.REPEAT_MODE_ONE->"1";Player.REPEAT_MODE_ALL->"∞";else->"—"},color=if(repeat!=0)Gold else Color.LightGray)} } } }
}
@Composable private fun MiniPlayer(p:MediaController?,ru:Boolean,open:()->Unit) {
    var title by remember { mutableStateOf("") }; var playing by remember { mutableStateOf(false) }
    LaunchedEffect(p){while(p!=null){title=p.mediaMetadata.title?.toString().orEmpty();playing=p.isPlaying;delay(400)}}
    if(title.isNotBlank()) Surface(tonalElevation=4.dp){Row(Modifier.fillMaxWidth().padding(horizontal=12.dp),verticalAlignment=Alignment.CenterVertically){TextButton(onClick=open,modifier=Modifier.weight(1f)){Text(title,maxLines=1)};TextButton(onClick={if(playing)p?.pause() else p?.play()}){Text(if(playing)tr(ru,"Пауза","Pause") else tr(ru,"Играть","Play"))}}}
}

@Composable private fun AuthorPage(author:Author,ru:Boolean){
    val ctx=LocalContext.current
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(18.dp),verticalArrangement=Arrangement.spacedBy(14.dp)){
        item{Header(tr(ru,"Об авторе","About the author"),tr(ru,"Творчество и биография","Creativity and biography"))}
        item{Card(Modifier.fillMaxWidth()){Column(Modifier.fillMaxWidth().padding(24.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(12.dp)){BrandImage(author.photo,Modifier.size(150.dp));Text(author.name,style=MaterialTheme.typography.headlineMedium,fontWeight=FontWeight.Bold);Text(tr(ru,"Биография","Biography"),style=MaterialTheme.typography.titleLarge);Text((if(ru)author.bioRu.ifBlank{author.bioEn}else author.bioEn.ifBlank{author.bioRu}).ifBlank{tr(ru,"Биография будет добавлена позже.","Biography will be added later.")});author.links.forEach{(label,url)->OutlinedButton(onClick={openLink(ctx,url,ru)}){Text(label.ifBlank{url})}}}}}
    }
}
@Composable private fun SettingsPage(ru:Boolean,s:Settings,theme:(String)->Unit,language:(String)->Unit,notifications:(Boolean)->Unit,configured:Boolean,syncLabel:String,refreshing:Boolean,refresh:()->Unit){
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(18.dp),verticalArrangement=Arrangement.spacedBy(14.dp)){
        item{Header(tr(ru,"Настройки","Settings"),tr(ru,"Персонализация","Personalization"))}
        item { Card(Modifier.fillMaxWidth()) { Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(tr(ru,"Обновление контента","Content sync"), style = MaterialTheme.typography.titleLarge)
            Text(syncLabel)
            if (configured) OutlinedButton(onClick = refresh, enabled = !refreshing) { Text(tr(ru,"Обновить сейчас","Refresh now")) }
            else Text(tr(ru,"Сервер каталога пока не подключён.","Catalog server is not configured yet."), style = MaterialTheme.typography.bodySmall)
        } } }
        item{Card(Modifier.fillMaxWidth()){Column(Modifier.padding(16.dp)){Text(tr(ru,"Оформление","Appearance"),style=MaterialTheme.typography.titleLarge);listOf("dark" to tr(ru,"Тёмная","Dark"),"light" to tr(ru,"Светлая","Light"),"system" to tr(ru,"Системная","System")).forEach{(v,l)->Row(verticalAlignment=Alignment.CenterVertically){RadioButton(selected=s.theme==v,onClick={theme(v)});Text(l)}}}}}
        item{Card(Modifier.fillMaxWidth()){Column(Modifier.padding(16.dp)){Text(tr(ru,"Язык","Language"),style=MaterialTheme.typography.titleLarge);listOf("ru" to "Русский","en" to "English","system" to tr(ru,"Системный","System")).forEach{(v,l)->Row(verticalAlignment=Alignment.CenterVertically){RadioButton(selected=s.language==v,onClick={language(v)});Text(l)}}}}}
        item{Card(Modifier.fillMaxWidth()){Row(Modifier.padding(16.dp),verticalAlignment=Alignment.CenterVertically){Column(Modifier.weight(1f)){Text(tr(ru,"Уведомления","Notifications"),style=MaterialTheme.typography.titleMedium);Text(tr(ru,"Предпочтение для будущих уведомлений. Push пока не подключён.","Preference for future notifications. Push is not connected yet."),style=MaterialTheme.typography.bodySmall)};Switch(checked=s.notifications,onCheckedChange=notifications)}}}
        item{Card(Modifier.fillMaxWidth()){Column(Modifier.padding(20.dp),horizontalAlignment=Alignment.CenterHorizontally){Image(painterResource(R.drawable.brand_logo),null,Modifier.size(76.dp));Text("Swart Flame");Text(tr(ru,"Версия 1.0.0","Version 1.0.0"))}}}
    }
}
