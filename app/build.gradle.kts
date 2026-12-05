plugins { alias(libs.plugins.android.application); alias(libs.plugins.kotlin.android); alias(libs.plugins.kotlin.compose) }
val signingKeys = listOf("SF_KEYSTORE", "SF_STORE_PASSWORD", "SF_KEY_ALIAS", "SF_KEY_PASSWORD")
val canSign = signingKeys.all { !System.getenv(it).isNullOrBlank() }
android {
    namespace = "com.swartflame.app"
    compileSdk = 36
    defaultConfig { applicationId = "com.swartflame.app"; minSdk = 26; targetSdk = 36; versionCode = 1; versionName = "1.0.0" }
    signingConfigs {
        if (canSign) create("production") {
            storeFile = file(System.getenv("SF_KEYSTORE"))
            storePassword = System.getenv("SF_STORE_PASSWORD")
            keyAlias = System.getenv("SF_KEY_ALIAS")
            keyPassword = System.getenv("SF_KEY_PASSWORD")
        }
    }
    buildTypes {
        debug { applicationIdSuffix = ".debug" }
        release { if (canSign) signingConfig = signingConfigs.getByName("production"); isMinifyEnabled = true; isShrinkResources = true; proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt")) }
    }
    buildFeatures { compose = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}
kotlin { jvmToolchain(17) }
gradle.taskGraph.whenReady {
    if (allTasks.any { it.project == project && (it.name == "assembleRelease" || it.name == "bundleRelease") } && !canSign) error("Release signing is required. Set SF_KEYSTORE, SF_STORE_PASSWORD, SF_KEY_ALIAS, SF_KEY_PASSWORD.")
}
dependencies {
    implementation(platform(libs.compose.bom)); implementation(libs.compose.ui); implementation(libs.compose.foundation); implementation(libs.compose.animation); implementation(libs.compose.material); implementation(libs.compose.icons)
    implementation(libs.activity.compose); implementation(libs.core.ktx); implementation(libs.datastore); implementation(libs.media.player); implementation(libs.media.session); implementation(libs.coil.compose); implementation(libs.coil.network); implementation(libs.splash)
    testImplementation(libs.junit)
}
