plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.skyhoops.game"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.skyhoops.game"
        minSdk = 24
        targetSdk = 34
        versionCode = 3
        versionName = "2.1"
    }

    // One fixed sideload key, so every new build installs as an update over the last one.
    // It is public on purpose: use a private key for anything you put on the Play Store.
    signingConfigs {
        getByName("debug") {
            storeFile = file("sideload.keystore")
            storePassword = "android"
            keyAlias = "sideload"
            keyPassword = "android"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    // The game ships large pre-compressed MediaPipe model files; keep them byte-identical.
    androidResources {
        noCompress += listOf("data", "tflite", "binarypb", "woff2", "webp", "jpg")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
