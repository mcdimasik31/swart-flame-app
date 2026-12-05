# Swart Flame / Черное Пламя

Независимое Android-приложение автора: новости, книги, музыка, биография и настройки.

Версия 1.0.0, applicationId com.swartflame.app. JDK 17, Gradle 8.13, Android SDK 36.

Контент находится в app/src/main/assets/catalog.json. Используйте HTTPS-ссылки на разрешённые к публикации материалы. Реальные книги, биография и треки пока не предоставлены.

Для проверки: gradle :app:testDebugUnitTest :app:lintDebug :app:assembleDebug.

Для подписанной сборки нужен постоянный PKCS12-ключ, созданный и сохранённый владельцем:
`keytool -genkeypair -v -keystore swart-flame.p12 -storetype PKCS12 -alias swart-flame -keyalg RSA -keysize 3072 -validity 10000`

В GitHub Settings → Secrets and variables → Actions добавьте SF_KEYSTORE_BASE64 (base64 файла ключа), SF_STORE_PASSWORD, SF_KEY_ALIAS, SF_KEY_PASSWORD. Для локальной сборки задайте SF_KEYSTORE (путь к файлу) и остальные три переменные подписи. Не добавляйте ключ или пароли в Git. Храните резервную копию ключа отдельно.

Debug имеет суффикс .debug и не обновляет release-приложение. Все release должны использовать тот же ключ и возрастающий versionCode. Запустите Android workflow вручную для release после настройки Secrets.

## Получение APK

CI публикует тестовые APK в GitHub Releases как prerelease, а не в Actions Artifacts. Ссылка отображается в Summary успешного запуска. Подписанный release публикуется при ручном запуске workflow после настройки постоянного ключа. Тестовые APK имеют отдельный applicationId и не заменяют production. Репозиторий и его релизы приватные. Для каждой тестовой публикации используется уникальный тег; старые сборки не удаляются автоматически.
