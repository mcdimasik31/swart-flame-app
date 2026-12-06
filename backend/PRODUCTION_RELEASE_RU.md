# Постоянная подпись SWART FLAME (Windows)

Тестовые сборки используют com.swartflame.app.debug. Production использует com.swartflame.app.
Первая установка production — отдельное приложение, не обновление preview. Не удаляйте preview до проверки доступа к аккаунту и нужных данных.

## 1. Ключ владельца

Если production уже подписывался постоянным ключом, используйте именно существующий ключ. Не создавайте другой.
Если production никогда не подписывался, создайте PKCS12 локально с JDK 17+:

```powershell
keytool -genkeypair -v -storetype PKCS12 -keystore "$HOME\swart-flame-release.p12" -alias swartflame -keyalg RSA -keysize 3072 -validity 10000
keytool -list -v -storetype PKCS12 -keystore "$HOME\swart-flame-release.p12" -alias swartflame
```

Пароль вводите интерактивно, не в командной строке. PKCS12 обычно использует один пароль для хранилища и ключа.
Сохраните защищённую резервную копию файла и пароля отдельно. Не загружайте файл в Git, чат или открытые облачные папки.
Скопируйте SHA256 отпечаток сертификата из keytool (это публичный отпечаток, не приватный ключ).

## 2. Secrets и Variables

GitHub → Settings → Secrets and variables → Actions.
Создайте четыре repository secrets:

- SF_KEYSTORE_BASE64 — base64 файла PKCS12.
- SF_STORE_PASSWORD — пароль хранилища.
- SF_KEY_ALIAS — swartflame (или существующий alias).
- SF_KEY_PASSWORD — пароль ключа.

Чтобы скопировать base64 прямо в буфер обмена, не выводя на экран:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\swart-flame-release.p12")) | Set-Clipboard
```

Вставьте значение только в поле New repository secret и очистите буфер командой Set-Clipboard -Value ''.
Если GitHub не принимает размер значения, не разбивайте и не публикуйте ключ без отдельной безопасной настройки.
В Variables создайте SF_RELEASE_CERT_SHA256 — отпечаток SHA256 из keytool, допускаются двоеточия.

## 3. Сборка

Actions → React Native — APK → Run workflow → main → включить publish_release → Run workflow.
CI остановится, если ключ, пароль, закреплённый отпечаток или package/version не совпадут.
Публикация идёт только после проверки apksigner и метаданных aapt2. Релиз содержит APK, SHA256SUMS.txt и update.json.
Для первого production-релиза установите APK вручную. После второго production-релиза с более высоким versionCode проверьте встроенную загрузку и установку поверх первого.

## 4. Firebase и MAX

Для preview и production разные идентификаторы Android. Создайте Firebase Android-приложения под нужные идентификаторы, настройте Expo/EAS, FCM v1, SF_EXPO_PROJECT_ID и SF_GOOGLE_SERVICES_JSON для выбранной сборки. Не помещайте серверный сервисный ключ в APK.
Для MAX нужны собственный токен бота и ID канала, доступ бота к каналу, SF_MAX_BOT_TOKEN, SF_MAX_CHAT_ID, SF_MAX_CHANNEL_URL, SF_SUPABASE_SERVICE_ROLE_KEY и SF_MAX_SYNC_ENABLED. См. README.md.
Не включайте автоматическую доставку/синхронизацию до настройки и ручного теста. Проверяйте реальные результаты на устройстве.
