# Swart Flame — React Native

Основной проект: mobile/. Резервная Kotlin-версия сохранена в ветке legacy-kotlin; файлы старой версии оставлены для миграции. Новая сборка использует React 19.2, React Native 0.86, Expo SDK 57, TypeScript, Reanimated, SVG, Lucide, Montserrat (18 начертаний), Zod, AsyncStorage, Expo Image и Expo Audio.

Локально: Node 22, JDK 17, Android SDK 36. Подготовьте PNG из mobile/assets/brand.jpg (512x512), затем cd mobile && bash scripts/install.sh && npm run typecheck && npx expo prebuild --platform android && cd android && ./gradlew :app:assembleRelease. CI самостоятельно устанавливает совместимые версии Expo и создаёт Android-проект. Матрица нативных библиотек берётся из bundledNativeModules.json закреплённой версии Expo 57.0.34 до npm install. Lucide 0.544.0 поддерживает React 19. expo-asset и expo-constants приводятся к версиям SDK 57. Lockfile создаётся при первой установке, пока не закреплён в Git. Проверки CI включают TypeScript, тесты схемы, Metro и Expo Doctor.

Workflow React Native — APK публикует автономные preview APK в Releases. Production: вручную включить publish_release после настройки постоянного ключа (см. ниже). Прежний Kotlin workflow выключен для push. Идентификаторы сохранены: com.swartflame.app и .debug; versionCode 2. Миграция форматов настроек DataStore → AsyncStorage не реализована, а совместимость тестовых подписей между сборками не гарантируется. Официальный production APK ещё не выходил. Expo Audio поддерживает экран блокировки; переходы очереди через JS требуют проверки в фоне на устройстве. Серверный адрес и Push пока не настроены.


---

# Swart Flame / Черное Пламя

Независимое Android-приложение автора: новости, книги, музыка, биография и настройки.

Версия 1.0.0, applicationId com.swartflame.app. JDK 17, Gradle 8.13, Android SDK 36.

Контент находится в app/src/main/assets/catalog.json. Используйте HTTPS-ссылки на разрешённые к публикации материалы. Реальные книги, биография и треки пока не предоставлены.

Для проверки: gradle :app:testDebugUnitTest :app:lintDebug :app:assembleDebug.

Для подписанной сборки нужен постоянный PKCS12-ключ, созданный и сохранённый владельцем:
`keytool -genkeypair -v -keystore swart-flame.p12 -storetype PKCS12 -alias swart-flame -keyalg RSA -keysize 3072 -validity 10000`

В GitHub Settings → Secrets and variables → Actions добавьте SF_KEYSTORE_BASE64 (base64 файла ключа), SF_STORE_PASSWORD, SF_KEY_ALIAS, SF_KEY_PASSWORD. Для локальной сборки задайте SF_KEYSTORE (путь к файлу) и остальные три переменные подписи. Не добавляйте ключ или пароли в Git. Храните резервную копию ключа отдельно.

Debug имеет суффикс .debug и не обновляет release-приложение. Все release должны использовать тот же ключ и возрастающий versionCode. Запустите Android workflow вручную для release после настройки Secrets, отметив publish_release. По умолчанию ручной запуск создаёт только тестовую сборку.

## Получение APK

CI публикует тестовые APK в GitHub Releases как prerelease, а не в Actions Artifacts. Ссылка отображается в Summary успешного запуска. Подписанный release публикуется при ручном запуске workflow после настройки постоянного ключа. Тестовые APK имеют отдельный applicationId и не заменяют production. Репозиторий и его релизы приватные. Для каждой тестовой публикации используется уникальный тег; старые сборки не удаляются автоматически.

## Удалённый каталог

Приложение может читать публичный JSON-каталог с HTTPS-сервера без изменения APK при каждой публикации. Настройте переменную репозитория Settings → Secrets and variables → Actions → Variables → SF_CATALOG_URL (полный HTTPS URL файла, без авторизации, редиректов и секретных токенов). Для локальной сборки: gradle -PsfCatalogUrl=https://your-domain.example/catalog.json :app:assembleDebug. Сам адрес фиксируется в APK при сборке, последующее изменение содержимого JSON не требует сборки.

Шаблон: content/catalog.example.json. Поля schemaVersion (1), news, books, tracks, author обязательны; у каждой записи уникальный стабильный id и минимум одно название. Поля titleRu/titleEn, bodyRu/bodyEn, image, date, read, buy, audio соответствуют моделям каталога. Все непустые ссылки должны быть HTTPS, без встроенных логина и пароля. Обложки и аудио могут размещаться отдельно. Максимум 2 МиБ JSON и 2000 записей на раздел. Автор: name, bioRu, bioEn, photo, links (массив объектов label и url).

При запуске приложение сначала показывает локальный или ранее проверенный сохранённый каталог, затем запрашивает сервер в фоне. При ошибке или отсутствии Интернета прежний каталог не затирается. Ручное обновление — в настройках или через иконку обновления. Публичный сервер пока не развёрнут, URL по умолчанию пуст. Не помещайте токены или персональные данные в публичный каталог. Это только доставка контента, не админ-панель, не push и не механизм обновления APK.

## React Native: проверка каталога

Встроенный каталог находится в mobile/src/catalog.local.json; CI копирует туда content/catalog.example.json. `npm test` проверяет схему, размер, идентификаторы и HTTPS-ссылки. При локальной разработке после изменения шаблона скопируйте его в mobile/src/catalog.local.json. Серверный каталог остаётся основным источником при настроенном HTTPS-адресе.

### Исправление установки SDK 57

Версии `expo-asset` и `expo-constants` в overrides теперь задаются буквальными диапазонами, совпадающими с прямыми зависимостями из матрицы SDK. npm-ссылки `$expo-constants` и `$expo-asset` не используются. Пять тестов резолвера выполняются до npm install; затем создаётся lockfile и выполняется npm ci. Не используются --force и --legacy-peer-deps. Lockfile создаётся на CI, пока не закреплён в репозитории.

### Согласование TypeScript с Expo

По журналу сборки 47493924199 установка 543 пакетов завершилась успешно. Для SDK 57.0.34 требуется TypeScript ~6.0.3 вместо ~5.9.2. Полная матрица успешно установленных нативных зависимостей добавлена в package.json; резолвер также проверяет версии инструментов разработки. Проверки TypeScript, тестов и Metro разделены в CI. Lockfile пока генерируется на CI.
